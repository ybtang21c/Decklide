package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"testing"
)

func testWebRoot(t *testing.T, version string) string {
	t.Helper()
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "assets"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "index.html"), []byte("<!doctype html><div id=\"root\">deckup</div>"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "assets", "app.js"), []byte("console.log('deckup');"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "sw.js"), []byte("self.addEventListener('fetch', function() {});"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "version.json"), []byte(fmt.Sprintf(`{"app":"Decklide","version":%q,"requirementsBaseline":"0.18.0"}`, version)), 0o644); err != nil {
		t.Fatal(err)
	}
	resolved, err := resolveWebRoot(root)
	if err != nil {
		t.Fatal(err)
	}
	return resolved
}

func newTestServer(t *testing.T, root string) *httptest.Server {
	t.Helper()
	server := httptest.NewServer(newHandler(root, defaultPort, readAppInfo(root)))
	t.Cleanup(server.Close)
	return server
}

func TestStaticFilesServeIndexAndAssets(t *testing.T) {
	root := testWebRoot(t, "0.10.0")
	server := newTestServer(t, root)

	response, err := http.Get(server.URL + "/")
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	body, _ := io.ReadAll(response.Body)
	if response.StatusCode != http.StatusOK {
		t.Fatalf("GET / status = %d", response.StatusCode)
	}
	if !strings.Contains(string(body), "deckup") {
		t.Fatalf("GET / did not return index.html: %q", body)
	}
	csp := response.Header.Get("Content-Security-Policy")
	if csp == "" {
		t.Fatal("missing Content-Security-Policy response header")
	}
	if !strings.Contains(csp, "connect-src 'self' http: https:") {
		t.Fatalf("CSP does not allow FR-16 remote-image preparation: %q", csp)
	}
	if response.Header.Get("X-Content-Type-Options") != "nosniff" {
		t.Fatal("missing nosniff header")
	}

	asset, err := http.Get(server.URL + "/assets/app.js")
	if err != nil {
		t.Fatal(err)
	}
	assetBody, _ := io.ReadAll(asset.Body)
	asset.Body.Close()
	if asset.StatusCode != http.StatusOK || !strings.Contains(string(assetBody), "deckup") {
		t.Fatalf("asset status/body unexpected: %d %q", asset.StatusCode, assetBody)
	}

	sw, err := http.Get(server.URL + "/sw.js")
	if err != nil {
		t.Fatal(err)
	}
	sw.Body.Close()
	if sw.Header.Get("Cache-Control") != "no-cache" {
		t.Fatalf("sw.js Cache-Control = %q, want no-cache", sw.Header.Get("Cache-Control"))
	}
}

func TestStaticFilesDisableDirectoriesAndTraversal(t *testing.T) {
	root := testWebRoot(t, "0.10.0")
	server := newTestServer(t, root)

	for _, requestPath := range []string{"/assets", "/assets/", "/missing.js"} {
		response, err := http.Get(server.URL + requestPath)
		if err != nil {
			t.Fatal(err)
		}
		response.Body.Close()
		if response.StatusCode != http.StatusNotFound {
			t.Errorf("GET %s status = %d, want 404", requestPath, response.StatusCode)
		}
	}

	client := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	response, err := client.Get(server.URL + "/../secret.txt")
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(response.Body)
	response.Body.Close()
	if strings.Contains(string(body), "top-secret") {
		t.Fatal("path traversal leaked a file outside web root")
	}

	direct := &staticFiles{root: root}
	request := httptest.NewRequest(http.MethodGet, "/../secret.txt", nil)
	recorder := httptest.NewRecorder()
	direct.ServeHTTP(recorder, request)
	if recorder.Code == http.StatusOK {
		t.Fatal("static handler served a traversal request")
	}
}

func TestStaticFilesRejectSymlinkEscape(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("creating symlinks requires extra privileges on Windows")
	}
	parent := t.TempDir()
	outside := filepath.Join(parent, "secret.txt")
	if err := os.WriteFile(outside, []byte("top-secret"), 0o644); err != nil {
		t.Fatal(err)
	}
	root := filepath.Join(parent, "web")
	if err := os.MkdirAll(root, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "index.html"), []byte("index"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(root, "leak.txt")); err != nil {
		t.Skipf("symlink unavailable: %v", err)
	}
	handler := &staticFiles{root: root}
	request := httptest.NewRequest(http.MethodGet, "/leak.txt", nil)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code == http.StatusOK {
		t.Fatal("static handler served a symlink escaping the web root")
	}
}

func TestHandlerRejectsNonLoopbackHost(t *testing.T) {
	root := testWebRoot(t, "0.10.0")
	handler := newHandler(root, defaultPort, readAppInfo(root))
	request := httptest.NewRequest(http.MethodGet, "/", nil)
	request.Host = "rebind.example:47831"
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusMisdirectedRequest {
		t.Fatalf("non-loopback Host status = %d, want 421", recorder.Code)
	}
}

func TestStaticFilesRejectNonGetMethods(t *testing.T) {
	root := testWebRoot(t, "0.10.0")
	server := newTestServer(t, root)

	request, err := http.NewRequest(http.MethodPost, server.URL+"/", strings.NewReader("x"))
	if err != nil {
		t.Fatal(err)
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusMethodNotAllowed {
		t.Fatalf("POST / status = %d, want 405", response.StatusCode)
	}
	if response.Header.Get("Allow") != "GET, HEAD" {
		t.Fatalf("Allow header = %q", response.Header.Get("Allow"))
	}
}

func TestHealthEndpointAndExistingInstanceDetection(t *testing.T) {
	root := testWebRoot(t, "0.10.0")
	server := newTestServer(t, root)

	response, err := http.Get(server.URL + healthPath)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		t.Fatalf("health status = %d", response.StatusCode)
	}
	var health healthResponse
	if err := json.NewDecoder(response.Body).Decode(&health); err != nil {
		t.Fatal(err)
	}
	if health.App != appMarker || health.AppVersion != "0.10.0" || health.Origin != "http://127.0.0.1:47831/" {
		t.Fatalf("unexpected health response: %+v", health)
	}

	parsed, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	port, err := strconv.Atoi(parsed.Port())
	if err != nil {
		t.Fatal(err)
	}
	if !checkExisting(port, "0.10.0") {
		t.Fatal("checkExisting did not detect the running test instance")
	}
	if checkExisting(port, "9.9.9") {
		t.Fatal("checkExisting must reject a different app version")
	}
}

func TestParseOptionsAndAppInfo(t *testing.T) {
	opts, err := parseOptions(nil, io.Discard)
	if err != nil {
		t.Fatal(err)
	}
	if opts.port != defaultPort || opts.noOpen || opts.webRoot != "" || opts.desktop {
		t.Fatalf("unexpected defaults: %+v", opts)
	}
	if _, err := parseOptions([]string{"--port", "0"}, io.Discard); err == nil {
		t.Fatal("port 0 should be rejected")
	}
	if _, err := parseOptions([]string{"extra"}, io.Discard); err == nil {
		t.Fatal("unexpected positional argument should be rejected")
	}
	opts, err = parseOptions([]string{
		"--no-open", "--port", "48000", "--web-root", "/tmp/web",
		"--desktop", "--browser", "/tmp/chrome", "--profile-dir", "/tmp/profile",
	}, io.Discard)
	if err != nil {
		t.Fatal(err)
	}
	if !opts.noOpen || opts.port != 48000 || opts.webRoot != "/tmp/web" ||
		!opts.desktop || opts.browser != "/tmp/chrome" || opts.profileDir != "/tmp/profile" {
		t.Fatalf("flag parsing failed: %+v", opts)
	}

	root := testWebRoot(t, "0.10.0")
	info := readAppInfo(root)
	if info.App != "Decklide" || info.Version != "0.10.0" || info.RequirementsBaseline != "0.18.0" {
		t.Fatalf("unexpected app info: %+v", info)
	}
}

func TestRunVersionAndMissingWebRoot(t *testing.T) {
	var stdout, stderr strings.Builder
	if code := run([]string{"--version"}, &stdout, &stderr); code != 0 {
		t.Fatalf("--version exit = %d", code)
	}
	if !strings.Contains(stdout.String(), "0.10.0-preview") {
		t.Fatalf("--version output = %q", stdout.String())
	}
	stdout.Reset()
	stderr.Reset()
	if code := run([]string{"--web-root", filepath.Join(t.TempDir(), "missing"), "--no-open"}, &stdout, &stderr); code == 0 {
		t.Fatal("missing web root should fail")
	}
	if !strings.Contains(stderr.String(), "web root") {
		t.Fatalf("missing web root error = %q", stderr.String())
	}
}
