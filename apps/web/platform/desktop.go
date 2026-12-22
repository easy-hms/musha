package platform

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/url"
	"strconv"
	"strings"

	laravel "go.laravel.com"
	"go.laravel.com/config"
)

func desktopConfig() (*config.Env, *config.Config, error) {
	env := config.ReadEnv(".")
	cfg := config.FromEnv(env)
	if err := env.Err(); err != nil {
		return nil, nil, err
	}
	if cfg.Database.URL != "sqlite:storage/database.sqlite" || cfg.Database.WriteURL != "" ||
		cfg.Database.Default != "" || len(cfg.Database.ReadHosts) != 0 {
		return nil, nil, errors.New("the desktop launcher requires the managed SQLite database")
	}
	return env, cfg, nil
}

func DesktopSettings(output io.Writer) error {
	_, cfg, err := desktopConfig()
	if err != nil {
		return err
	}
	staffURL := ""
	if candidate, err := url.Parse(cfg.App.URL); err == nil && candidate.Scheme == "https" && candidate.Hostname() != "" &&
		candidate.User == nil && candidate.RawQuery == "" && candidate.Fragment == "" && (candidate.Path == "" || candidate.Path == "/") {
		host := strings.TrimSuffix(strings.ToLower(candidate.Hostname()), ".")
		address := net.ParseIP(host)
		if host != "localhost" && !strings.HasSuffix(host, ".localhost") && !address.IsLoopback() && !address.IsUnspecified() {
			staffURL = "https://" + candidate.Host
		}
	}
	return json.NewEncoder(output).Encode(struct {
		HasKey   bool   `json:"hasKey"`
		Port     int    `json:"port"`
		StaffURL string `json:"staffUrl"`
	}{cfg.App.Key != "", cfg.Server.Port, staffURL})
}

func ServeDesktop(control io.Reader) error {
	env, cfg, err := desktopConfig()
	if err != nil {
		return err
	}
	if err := env.Export(); err != nil {
		return err
	}
	options := Options()
	options.Config, options.Env = cfg, env
	app, err := laravel.New(options)
	if err != nil {
		return err
	}
	defer app.Close()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go func() {
		_, _ = io.Copy(io.Discard, control)
		cancel()
	}()
	return app.Serve(ctx, net.JoinHostPort("127.0.0.1", strconv.Itoa(cfg.Server.Port)))
}
