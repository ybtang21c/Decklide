// Command DecklidePortable is the FR-15 portable/installer launcher. It starts a
// read-only static server for the bundled Decklide web app on the fixed loopback
// origin and opens either the user's default browser or a Chromium app window.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

const (
	appMarker      = "deckup-portable"
	defaultHost    = "127.0.0.1"
	defaultPort    = 47831
	healthPath     = "/_deckup/health"
	maxHealthBytes = 4096

	// Keep this aligned with the CSP meta in the served index.html. connect-src
	// permits FR-16 remote-image byte preparation through the explicit local
	// cache pipeline; remote scripts/styles remain blocked.
	contentSecurityPolicy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: http: https:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' http: https:; worker-src 'self' blob:; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'"
)

// launcherVersion can be overridden with -ldflags "-X main.launcherVersion=...".
var launcherVersion = "0.11.0-preview"

// desktopDefaultMode is overridden to "true" by the installer launcher builds.
// A string is used because Go's -X linker flag cannot assign a bool.
var desktopDefaultMode = "false"

type options struct {
	port        int
	webRoot     string
	noOpen      bool
	desktop     bool
	browser     string
	profileDir  string
	showVersion bool
}

type appInfo struct {
	App                  string `json:"app"`
	Version              string `json:"version"`
	RequirementsBaseline string `json:"requirementsBaseline"`
}

type healthResponse struct {
	App                  string `json:"app"`
	LauncherVersion      string `json:"launcherVersion"`
	AppVersion           string `json:"appVersion"`
	RequirementsBaseline string `json:"requirementsBaseline"`
	Origin               string `json:"origin"`
}

func main() {
	os.Exit(run(os.Args[1:], os.Stdout, os.Stderr))
}

func run(args []string, stdout, stderr io.Writer) int {
	opts, err := parseOptions(args, stderr)
	if err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		fmt.Fprintf(stderr, "error: %v\n", err)
		return 2
	}
	if opts.showVersion {
		fmt.Fprintf(stdout, "Decklide launcher %s (%s/%s)\n", launcherVersion, runtime.GOOS, runtime.GOARCH)
		return 0
	}

	webRoot, err := resolveWebRoot(opts.webRoot)
	if err != nil {
		fmt.Fprintf(stderr, "error: %v\n", err)
		return 1
	}
	info := readAppInfo(webRoot)
	addr := net.JoinHostPort(defaultHost, strconv.Itoa(opts.port))
	appURL := "http://" + addr + "/"

	openURL := appURL
	if opts.desktop {
		openURL = desktopQueryURL(appURL)
	}

	listener, err := net.Listen("tcp", addr)
	if err != nil {
		if checkExisting(opts.port, info.Version) {
			fmt.Fprintf(stdout, "Decklide is already running at %s\n", appURL)
			if !opts.noOpen {
				if openErr := openApplication(appURL, opts); openErr != nil {
					fmt.Fprintf(stderr, "Automatic browser open failed: %v\nOpen %s manually.\n", openErr, openURL)
				}
			}
			return 0
		}
		fmt.Fprintf(stderr, "error: cannot listen on %s: %v\n", addr, err)
		fmt.Fprintf(stderr, "The loopback origin must stay fixed so browser-local themes, fonts and workspace records remain in the same origin. Close the process using port %d or use another port only for a separate test profile.\n", opts.port)
		return 1
	}

	idle := make(chan struct{}, 1)
	handler := newHandlerWithOptions(webRoot, opts.port, info, handlerOptions{
		desktopMode: opts.desktop,
		desktopIdle: func() {
			select {
			case idle <- struct{}{}:
			default:
			}
		},
	})
	server := &http.Server{
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
	}

	fmt.Fprintf(stdout, "Decklide launcher %s (%s/%s)\n", launcherVersion, runtime.GOOS, runtime.GOARCH)
	if info.Version != "" {
		fmt.Fprintf(stdout, "App version: %s", info.Version)
		if info.RequirementsBaseline != "" {
			fmt.Fprintf(stdout, " (requirements baseline %s)", info.RequirementsBaseline)
		}
		fmt.Fprintln(stdout)
	} else {
		fmt.Fprintln(stdout, "App version: unknown (version.json missing or invalid)")
	}
	fmt.Fprintf(stdout, "Serving: %s\n", webRoot)
	fmt.Fprintf(stdout, "Open: %s\n", openURL)
	if opts.desktop {
		fmt.Fprintln(stdout, "Desktop mode: Chromium app window; it closes the local server after its last window closes.")
	}
	if opts.port != defaultPort {
		fmt.Fprintln(stdout, "Note: a non-default port is a different browser origin; use it only for isolated testing.")
	}
	fmt.Fprintln(stdout, "Press Ctrl+C to stop.")

	if !opts.noOpen {
		if err := openApplication(appURL, opts); err != nil {
			fmt.Fprintf(stderr, "Automatic browser open failed: %v\nOpen %s manually.\n", err, openURL)
		}
	}

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt)
	defer signal.Stop(stop)
	go func() {
		select {
		case <-stop:
		case <-idle:
		}
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		if err := server.Shutdown(ctx); err != nil {
			// SSE streams are long-lived; make sure an interrupt never leaves
			// the process waiting for a browser window that is being closed.
			_ = server.Close()
		}
	}()

	if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
		fmt.Fprintf(stderr, "error: server stopped: %v\n", err)
		return 1
	}
	return 0
}

func parseOptions(args []string, stderr io.Writer) (options, error) {
	var opts options
	flags := flag.NewFlagSet("DecklideLauncher", flag.ContinueOnError)
	flags.SetOutput(stderr)
	flags.IntVar(&opts.port, "port", defaultPort, "loopback port to listen on; changing it changes the browser origin")
	flags.StringVar(&opts.webRoot, "web-root", "", "directory containing index.html and the built Decklide web app (default: web next to the executable, or Contents/Resources/web inside a macOS app bundle)")
	flags.BoolVar(&opts.noOpen, "no-open", false, "do not open the browser (used by automated checks)")
	flags.BoolVar(&opts.desktop, "desktop", desktopModeDefault(), "open a Chrome/Edge/Chromium/Vivaldi app window; when its last window closes, shut down the local server")
	flags.StringVar(&opts.browser, "browser", "", "explicit Chrome/Edge/Chromium/Vivaldi executable for --desktop (testing and unusual installs)")
	flags.StringVar(&opts.profileDir, "profile-dir", "", "optional Chromium profile directory for --desktop (default: browser's normal profile)")
	flags.BoolVar(&opts.showVersion, "version", false, "print launcher version and exit")
	flags.Usage = func() {
		fmt.Fprintf(flags.Output(), "Decklide launcher\n\n")
		fmt.Fprintf(flags.Output(), "Usage: %s [options]\n\n", filepath.Base(os.Args[0]))
		fmt.Fprintln(flags.Output(), "Serves the built Decklide web app from a fixed loopback origin and opens it in the default browser or a Chromium app window.")
		fmt.Fprintln(flags.Output(), "The launcher serves read-only assets and does not write to the web directory or user files.")
		fmt.Fprintln(flags.Output())
		flags.PrintDefaults()
	}
	if err := flags.Parse(args); err != nil {
		return opts, err
	}
	if flags.NArg() != 0 {
		return opts, fmt.Errorf("unexpected argument: %s", flags.Arg(0))
	}
	if opts.port < 1 || opts.port > 65535 {
		return opts, fmt.Errorf("port must be between 1 and 65535")
	}
	return opts, nil
}

func resolveWebRoot(value string) (string, error) {
	if strings.TrimSpace(value) == "" {
		executable, err := os.Executable()
		if err != nil {
			return "", fmt.Errorf("cannot locate executable: %w", err)
		}
		if resolved, err := filepath.EvalSymlinks(executable); err == nil {
			executable = resolved
		}
		value = defaultWebRootForExecutable(executable)
	}
	absolute, err := filepath.Abs(value)
	if err != nil {
		return "", fmt.Errorf("cannot resolve web root %q: %w", value, err)
	}
	resolved, err := filepath.EvalSymlinks(absolute)
	if err != nil {
		return "", fmt.Errorf("web root %q is not available: %w", value, err)
	}
	info, err := os.Stat(resolved)
	if err != nil {
		return "", fmt.Errorf("web root %q is not available: %w", value, err)
	}
	if !info.IsDir() {
		return "", fmt.Errorf("web root %q is not a directory", value)
	}
	if _, err := os.Stat(filepath.Join(resolved, "index.html")); err != nil {
		return "", fmt.Errorf("web root %q has no index.html", value)
	}
	return resolved, nil
}

func defaultWebRootForExecutable(executable string) string {
	nextToExecutable := filepath.Join(filepath.Dir(executable), "web")
	if _, err := os.Stat(filepath.Join(nextToExecutable, "index.html")); err == nil {
		return nextToExecutable
	}
	// A standard macOS .app bundle keeps the web payload in Resources. The
	// launcher executable lives in Contents/MacOS, so look one level up.
	appResources := filepath.Join(filepath.Dir(executable), "..", "Resources", "web")
	if _, err := os.Stat(filepath.Join(appResources, "index.html")); err == nil {
		return appResources
	}
	return nextToExecutable
}

func readAppInfo(webRoot string) appInfo {
	raw, err := os.ReadFile(filepath.Join(webRoot, "version.json"))
	if err != nil {
		return appInfo{}
	}
	var info appInfo
	if err := json.Unmarshal(raw, &info); err != nil {
		return appInfo{}
	}
	return info
}

func newHandler(webRoot string, port int, info appInfo) http.Handler {
	return newHandlerWithOptions(webRoot, port, info, handlerOptions{})
}

func newHandlerWithOptions(
	webRoot string,
	port int,
	info appInfo,
	options handlerOptions,
) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc(healthPath, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(healthResponse{
			App:                  appMarker,
			LauncherVersion:      launcherVersion,
			AppVersion:           info.Version,
			RequirementsBaseline: info.RequirementsBaseline,
			Origin:               "http://" + net.JoinHostPort(defaultHost, strconv.Itoa(port)) + "/",
		})
	})
	if options.desktopMode {
		mux.Handle(desktopEventsPath, newDesktopLifecycle(options.desktopIdleGrace, options.desktopIdle))
	}
	mux.Handle("/", &staticFiles{root: webRoot})
	return withSecurityHeaders(mux)
}

func withSecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := w.Header()
		header.Set("Content-Security-Policy", contentSecurityPolicy)
		header.Set("X-Content-Type-Options", "nosniff")
		header.Set("Referrer-Policy", "no-referrer")
		header.Set("X-Frame-Options", "DENY")
		// Reject non-loopback Host headers (for example DNS-rebinding attempts).
		host := r.Host
		if parsedHost, _, err := net.SplitHostPort(host); err == nil {
			host = parsedHost
		}
		if host != defaultHost {
			http.Error(w, "invalid host", http.StatusMisdirectedRequest)
			return
		}
		next.ServeHTTP(w, r)
	})
}

type staticFiles struct {
	root string
}

func (h *staticFiles) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	requestPath := r.URL.Path
	if requestPath == "" {
		requestPath = "/"
	}
	if strings.Contains(requestPath, "\\") || strings.Contains(requestPath, "..") {
		http.NotFound(w, r)
		return
	}
	relative := strings.TrimPrefix(path.Clean(requestPath), "/")
	if relative == "" {
		relative = "index.html"
	}
	if !fs.ValidPath(relative) {
		http.NotFound(w, r)
		return
	}

	target := filepath.Join(h.root, filepath.FromSlash(relative))
	info, err := os.Stat(target)
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}
	resolved, err := filepath.EvalSymlinks(target)
	if err != nil || !withinRoot(h.root, resolved) {
		http.NotFound(w, r)
		return
	}

	if shouldDisableCache(relative) {
		w.Header().Set("Cache-Control", "no-cache")
	}
	http.ServeFile(w, r, resolved)
}

func withinRoot(root, target string) bool {
	relative, err := filepath.Rel(root, target)
	if err != nil {
		return false
	}
	return relative != ".." && !strings.HasPrefix(relative, ".."+string(os.PathSeparator))
}

func shouldDisableCache(relative string) bool {
	switch relative {
	case "index.html", "sw.js", "registerSW.js", "manifest.webmanifest", "version.json":
		return true
	default:
		return false
	}
}

func checkExisting(port int, expectedAppVersion string) bool {
	client := &http.Client{
		Timeout: 800 * time.Millisecond,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	url := "http://" + net.JoinHostPort(defaultHost, strconv.Itoa(port)) + healthPath
	response, err := client.Get(url)
	if err != nil {
		return false
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return false
	}
	var health healthResponse
	if err := json.NewDecoder(io.LimitReader(response.Body, maxHealthBytes)).Decode(&health); err != nil {
		return false
	}
	if health.App != appMarker {
		return false
	}
	if expectedAppVersion != "" && health.AppVersion != expectedAppVersion {
		return false
	}
	return true
}

func openBrowser(url string) error {
	var command *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		command = exec.Command("open", url)
	case "windows":
		command = exec.Command("cmd", "/C", "start", "", url)
	default:
		command = exec.Command("xdg-open", url)
	}
	return command.Start()
}
