package main

import (
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

const (
	desktopEventsPath  = "/_deckup/desktop/events"
	desktopQuerySuffix = "?desktop=1"
	desktopIdleGrace   = 4 * time.Second
)

type handlerOptions struct {
	desktopMode      bool
	desktopIdleGrace time.Duration
	desktopIdle      func()
}

func desktopModeDefault() bool {
	return strings.EqualFold(strings.TrimSpace(desktopDefaultMode), "true") ||
		strings.TrimSpace(desktopDefaultMode) == "1"
}

func desktopQueryURL(appURL string) string {
	return strings.TrimSuffix(appURL, "/") + "/" + desktopQuerySuffix
}

// openApplication opens the app URL. Portable builds keep the historical
// default-browser behavior. Installer builds default to a Chromium app window
// (Chrome/Edge/Chromium) while still falling back to the default browser if no
// Chromium browser can be found.
func openApplication(appURL string, opts options) error {
	if !opts.desktop {
		return openBrowser(appURL)
	}
	url := desktopQueryURL(appURL)
	args := desktopBrowserArgs(url, opts.profileDir)
	if browser := findChromiumBrowser(opts.browser); browser != "" {
		if err := startChromium(browser, args); err == nil {
			return nil
		}
	}
	if runtime.GOOS == "darwin" {
		for _, name := range []string{"Google Chrome", "Microsoft Edge", "Chromium"} {
			command := exec.Command("open", append([]string{"-na", name, "--args"}, args...)...)
			if err := command.Run(); err == nil {
				return nil
			}
		}
	}
	return openBrowser(url)
}

func desktopBrowserArgs(url, profileDir string) []string {
	args := []string{
		"--app=" + url,
		"--no-first-run",
		"--no-default-browser-check",
		"--window-size=1440,960",
	}
	if profileDir = strings.TrimSpace(profileDir); profileDir != "" {
		args = append(args, "--user-data-dir="+profileDir)
	}
	return args
}

func startChromium(browser string, args []string) error {
	command := exec.Command(browser, args...)
	// Installer builds use a GUI subsystem on Windows, and macOS app bundles have
	// no terminal. Do not attach the browser's streams to our own stdout/stderr.
	command.Stdout = io.Discard
	command.Stderr = io.Discard
	return command.Start()
}

func findChromiumBrowser(override string) string {
	for _, candidate := range []string{override, os.Getenv("DECKLIDE_BROWSER")} {
		candidate = strings.TrimSpace(candidate)
		if candidate == "" {
			continue
		}
		candidate = expandHome(candidate)
		if isExistingFile(candidate) {
			return candidate
		}
	}
	for _, candidate := range chromiumCandidates() {
		if isExistingFile(candidate) {
			return candidate
		}
	}
	return ""
}

func chromiumCandidates() []string {
	home, _ := os.UserHomeDir()
	switch runtime.GOOS {
	case "darwin":
		return []string{
			"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
			filepath.Join(home, "Applications", "Google Chrome.app", "Contents", "MacOS", "Google Chrome"),
			"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
			filepath.Join(home, "Applications", "Microsoft Edge.app", "Contents", "MacOS", "Microsoft Edge"),
			"/Applications/Chromium.app/Contents/MacOS/Chromium",
			filepath.Join(home, "Applications", "Chromium.app", "Contents", "MacOS", "Chromium"),
		}
	case "windows":
		local := os.Getenv("LOCALAPPDATA")
		programFiles := os.Getenv("ProgramFiles")
		programFilesX86 := os.Getenv("ProgramFiles(x86)")
		var candidates []string
		for _, base := range []string{local, programFiles, programFilesX86} {
			if base != "" {
				candidates = append(candidates,
					filepath.Join(base, "Google", "Chrome", "Application", "chrome.exe"),
				)
			}
		}
		for _, base := range []string{programFiles, programFilesX86, local} {
			if base != "" {
				candidates = append(candidates,
					filepath.Join(base, "Microsoft", "Edge", "Application", "msedge.exe"),
				)
			}
		}
		return candidates
	default:
		commands := []string{
			"google-chrome",
			"google-chrome-stable",
			"chromium",
			"chromium-browser",
			"microsoft-edge",
			"microsoft-edge-stable",
		}
		var candidates []string
		for _, name := range commands {
			if path, err := exec.LookPath(name); err == nil {
				candidates = append(candidates, path)
			}
		}
		return candidates
	}
}

func expandHome(value string) string {
	if value == "~" || strings.HasPrefix(value, "~/") || strings.HasPrefix(value, `~\`) {
		if home, err := os.UserHomeDir(); err == nil {
			if value == "~" {
				return home
			}
			return filepath.Join(home, value[2:])
		}
	}
	return value
}

func isExistingFile(path string) bool {
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}
