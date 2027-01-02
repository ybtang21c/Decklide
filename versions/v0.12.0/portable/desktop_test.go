package main

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestDesktopEventsEndpointIsOnlyMountedInDesktopMode(t *testing.T) {
	root := testWebRoot(t, "0.12.0")
	server := httptest.NewServer(newHandler(root, defaultPort, readAppInfo(root)))
	t.Cleanup(server.Close)
	response, err := http.Get(server.URL + desktopEventsPath)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusNotFound {
		t.Fatalf("desktop events in normal mode = %d, want 404", response.StatusCode)
	}
}

func TestDesktopLifecycleShutsDownAfterLastConnection(t *testing.T) {
	root := testWebRoot(t, "0.12.0")
	idle := make(chan struct{}, 1)
	server := httptest.NewServer(newHandlerWithOptions(root, defaultPort, readAppInfo(root), handlerOptions{
		desktopMode:      true,
		desktopIdleGrace: 30 * time.Millisecond,
		desktopIdle: func() {
			select {
			case idle <- struct{}{}:
			default:
			}
		},
	}))
	t.Cleanup(server.Close)

	ctx, cancel := context.WithCancel(context.Background())
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, server.URL+desktopEventsPath, nil)
	if err != nil {
		t.Fatal(err)
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != http.StatusOK {
		t.Fatalf("desktop events status = %d", response.StatusCode)
	}
	if got := response.Header.Get("Content-Type"); got != "text/event-stream" {
		t.Fatalf("desktop events Content-Type = %q", got)
	}
	buffer := make([]byte, 16)
	if _, err := response.Body.Read(buffer); err != nil && err != io.EOF {
		t.Fatal(err)
	}
	cancel()
	response.Body.Close()

	select {
	case <-idle:
	case <-time.After(2 * time.Second):
		t.Fatal("idle callback did not fire after the last desktop client disconnected")
	}
}

func TestDesktopLifecycleReconnectCancelsPendingIdle(t *testing.T) {
	idle := make(chan struct{}, 1)
	lifecycle := newDesktopLifecycle(80*time.Millisecond, func() {
		select {
		case idle <- struct{}{}:
		default:
		}
	})
	disconnect := lifecycle.connect()
	disconnect()
	time.Sleep(30 * time.Millisecond)
	second := lifecycle.connect()
	time.Sleep(120 * time.Millisecond)
	select {
	case <-idle:
		t.Fatal("idle callback fired while the reconnected desktop client was active")
	default:
	}
	second()
	select {
	case <-idle:
	case <-time.After(time.Second):
		t.Fatal("idle callback did not fire after final disconnect")
	}
}

func TestDefaultWebRootSupportsAppBundleResources(t *testing.T) {
	root := t.TempDir()
	macOS := filepath.Join(root, "Contents", "MacOS")
	resources := filepath.Join(root, "Contents", "Resources", "web")
	if err := os.MkdirAll(macOS, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(resources, 0o755); err != nil {
		t.Fatal(err)
	}
	executable := filepath.Join(macOS, "decklide")
	if err := os.WriteFile(executable, []byte("binary"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(resources, "index.html"), []byte("index"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := defaultWebRootForExecutable(executable); got != resources {
		t.Fatalf("app bundle web root = %q, want %q", got, resources)
	}

	root = t.TempDir()
	web := filepath.Join(root, "web")
	if err := os.MkdirAll(web, 0o755); err != nil {
		t.Fatal(err)
	}
	executable = filepath.Join(root, "decklide")
	if err := os.WriteFile(executable, []byte("binary"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(web, "index.html"), []byte("index"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := defaultWebRootForExecutable(executable); got != web {
		t.Fatalf("adjacent web root = %q, want %q", got, web)
	}
}

func TestChromiumCandidatesUseChromeEdgeChromiumVivaldiOrder(t *testing.T) {
	home := filepath.Join("/home", "tester")
	windowsEnv := map[string]string{
		"LOCALAPPDATA":      filepath.Join("C:", "Users", "tester", "AppData", "Local"),
		"ProgramFiles":      filepath.Join("C:", "Program Files"),
		"ProgramFiles(x86)": filepath.Join("C:", "Program Files (x86)"),
	}
	tests := []struct {
		name    string
		goos    string
		env     map[string]string
		markers []string
	}{
		{
			name:    "macOS",
			goos:    "darwin",
			markers: []string{"Google Chrome", "Microsoft Edge", "Chromium", "Vivaldi"},
		},
		{
			name:    "Windows",
			goos:    "windows",
			env:     windowsEnv,
			markers: []string{"Google", "Microsoft", "Chromium", "Vivaldi"},
		},
		{
			name:    "Linux",
			goos:    "linux",
			markers: []string{"google-chrome", "microsoft-edge", "chromium", "vivaldi"},
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			getenv := func(name string) string {
				if test.env == nil {
					return ""
				}
				return test.env[name]
			}
			lookPath := func(name string) (string, error) {
				if filepath.IsAbs(name) {
					return name, nil
				}
				return filepath.Join("/usr", "bin", name), nil
			}
			candidates := chromiumCandidatesFor(test.goos, home, getenv, lookPath)
			joined := strings.Join(candidates, "\n")
			previous := -1
			for _, marker := range test.markers {
				index := strings.Index(joined, marker)
				if index < 0 {
					t.Fatalf("%s candidates do not contain %q: %v", test.name, marker, candidates)
				}
				if index <= previous {
					t.Fatalf("%s browser family order is wrong at %q: %v", test.name, marker, candidates)
				}
				previous = index
			}
			var vivaldi string
			if test.goos == "linux" {
				vivaldi = filepath.Join("/opt", "vivaldi", "vivaldi")
			} else {
				vivaldi = "Vivaldi"
			}
			if !strings.Contains(joined, vivaldi) {
				t.Fatalf("%s candidates do not include Vivaldi: %v", test.name, candidates)
			}
		})
	}
}

func TestChromiumBrowserOverrideAndAppArguments(t *testing.T) {
	root := t.TempDir()
	browser := filepath.Join(root, "chrome")
	if err := os.WriteFile(browser, []byte("binary"), 0o755); err != nil {
		t.Fatal(err)
	}
	if got := findChromiumBrowser(browser); got != browser {
		t.Fatalf("browser override = %q, want %q", got, browser)
	}
	args := desktopBrowserArgs("http://127.0.0.1:47831/?desktop=1", "/tmp/decklide-profile")
	joined := ""
	for _, arg := range args {
		joined += arg + "\n"
	}
	for _, want := range []string{
		"--app=http://127.0.0.1:47831/?desktop=1",
		"--user-data-dir=/tmp/decklide-profile",
		"--no-first-run",
	} {
		if !containsLine(joined, want) {
			t.Fatalf("desktop args missing %q: %q", want, args)
		}
	}
}

func containsLine(haystack, want string) bool {
	for len(haystack) > 0 {
		line := haystack
		if index := indexByte(haystack, '\n'); index >= 0 {
			line = haystack[:index]
			haystack = haystack[index+1:]
		} else {
			haystack = ""
		}
		if line == want {
			return true
		}
	}
	return false
}

func indexByte(value string, target byte) int {
	for index := 0; index < len(value); index++ {
		if value[index] == target {
			return index
		}
	}
	return -1
}
