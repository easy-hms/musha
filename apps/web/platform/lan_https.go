package platform

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"go.laravel.com/config"
	"go.laravel.com/console"
)

type lanConfigure struct {
	address string
	port    int
}

func (*lanConfigure) Name() string { return "lan:configure" }
func (*lanConfigure) Description() string {
	return "Configure the bundled Caddy proxy to serve the clinic over LAN HTTPS"
}

func (command *lanConfigure) Flags(flags *flag.FlagSet) {
	flags.StringVar(&command.address, "address", "", "DNS name staff devices use to reach this host")
	flags.IntVar(&command.port, "port", 443, "HTTPS port Caddy listens on")
}

func (command *lanConfigure) Run(ctx context.Context, terminal *console.Console) error {
	address := command.address
	if address == "" {
		hostname, _ := os.Hostname()
		options := []console.Option{console.Required(), console.Validate(func(value string) error {
			_, err := normalizeLANAddress(value)
			return err
		})}
		if suggestion := suggestedLANAddress(hostname); suggestion != "" {
			options = append(options, console.Default(suggestion))
		}
		answer, err := terminal.Ask(ctx, "Clinic address for staff devices", options...)
		if err != nil {
			return err
		}
		address = answer
	}
	origin, err := configureLANHTTPS(".", address, command.port)
	if err != nil {
		return err
	}
	terminal.Successf("LAN HTTPS configured for %s.", origin)
	return nil
}

var dnsLabel = regexp.MustCompile(`^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$`)

func normalizeLANAddress(value string) (string, error) {
	address := strings.TrimSuffix(strings.ToLower(strings.TrimSpace(value)), ".")
	if net.ParseIP(strings.Trim(address, "[]")) != nil {
		return "", errors.New("use a DNS name such as front-desk.local, not an IP address")
	}
	if address == "localhost" || strings.HasSuffix(address, ".localhost") {
		return "", errors.New("use a name other devices can resolve, not localhost")
	}
	labels := strings.Split(address, ".")
	if len(address) > 253 || len(labels) < 2 {
		return "", errors.New("use a full DNS name such as front-desk.local or clinic.home.arpa")
	}
	for _, label := range labels {
		if !dnsLabel.MatchString(label) {
			return "", fmt.Errorf("%q is not a valid DNS name", value)
		}
	}
	return address, nil
}

func suggestedLANAddress(hostname string) string {
	label, _, _ := strings.Cut(strings.ToLower(hostname), ".")
	label = strings.Trim(strings.Map(func(r rune) rune {
		if r >= 'a' && r <= 'z' || r >= '0' && r <= '9' || r == '-' {
			return r
		}
		return '-'
	}, label), "-")
	if len(label) > 63 {
		label = strings.Trim(label[:63], "-")
	}
	if label == "" || label == "localhost" {
		return ""
	}
	return label + ".local"
}

// configureLANHTTPS writes the Caddyfile and the matching .env settings in root.
// It is safe to rerun with a different address or port.
func configureLANHTTPS(root, address string, port int) (string, error) {
	address, err := normalizeLANAddress(address)
	if err != nil {
		return "", err
	}
	if port < 1 || port > 65535 {
		return "", errors.New("the HTTPS port must be between 1 and 65535")
	}
	env := config.ReadEnv(root)
	cfg := config.FromEnv(env)
	if err := env.Err(); err != nil {
		return "", err
	}
	if ip := net.ParseIP(cfg.Server.Host); ip == nil || !ip.IsLoopback() {
		return "", fmt.Errorf("SERVER_HOST must be a loopback address behind the proxy, not %q", cfg.Server.Host)
	}
	if cfg.Server.Port == port {
		return "", fmt.Errorf("the HTTPS port %d is already used by the clinic server", port)
	}

	origin := "https://" + address
	if port != 443 {
		origin += ":" + strconv.Itoa(port)
	}
	upstream := net.JoinHostPort(cfg.Server.Host, strconv.Itoa(cfg.Server.Port))
	caddyfile := fmt.Sprintf(`{
	admin off
	persist_config off
	skip_install_trust
	auto_https disable_redirects
	servers {
		protocols h1 h2
	}
	storage file_system storage/caddy
}

%s {
	tls internal
	reverse_proxy %s
}
`, origin, upstream)
	if err := writeProtected(filepath.Join(root, "Caddyfile"), []byte(caddyfile)); err != nil {
		return "", err
	}
	return origin, upsertEnv(filepath.Join(root, ".env"), [][2]string{
		{"APP_URL", origin},
		{"SESSION_SECURE_COOKIE", "true"},
		{"LARA_LAN_TRUST_LOOPBACK_PROXY", "true"},
	})
}

func upsertEnv(path string, values [][2]string) error {
	contents, err := os.ReadFile(path)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	text := string(contents)
	for _, value := range values {
		line := value[0] + "=" + value[1]
		pattern := regexp.MustCompile(`(?m)^[ \t]*(?:export[ \t]+)?` + value[0] + `[ \t]*=.*$`)
		if pattern.MatchString(text) {
			text = pattern.ReplaceAllLiteralString(text, line)
			continue
		}
		if text != "" && !strings.HasSuffix(text, "\n") {
			text += "\n"
		}
		text += line + "\n"
	}
	return writeProtected(path, []byte(text))
}

func writeProtected(path string, contents []byte) error {
	file, err := os.CreateTemp(filepath.Dir(path), "."+filepath.Base(path)+"-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	if err := file.Chmod(0o600); err != nil {
		_ = file.Close()
		return err
	}
	if _, err := file.Write(contents); err != nil {
		_ = file.Close()
		return err
	}
	if err := errors.Join(file.Sync(), file.Close()); err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}
