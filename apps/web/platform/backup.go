package platform

import (
	"context"
	"errors"
	"flag"
	"os"
	"path/filepath"

	"go.laravel.com/console"
	"go.laravel.com/db"
)

type clinicBackup struct{ output string }

func (*clinicBackup) Name() string        { return "maintenance:backup" }
func (*clinicBackup) Description() string { return "Write a protected SQLite snapshot to a new file" }

func (command *clinicBackup) Flags(flags *flag.FlagSet) {
	flags.StringVar(&command.output, "output", "", "Absolute path to a new backup file")
}

func (command *clinicBackup) Run(ctx context.Context, terminal *console.Console) error {
	if err := backupClinic(ctx, command.output); err != nil {
		return err
	}
	terminal.Success("SQLite snapshot created.")
	return nil
}

func backupClinic(ctx context.Context, destination string) error {
	if !filepath.IsAbs(destination) {
		return errors.New("a new absolute backup path is required")
	}
	file, err := os.CreateTemp(filepath.Dir(destination), ".clinic-backup-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	if _, err := db.Exec(ctx, "VACUUM INTO ?", file.Name()); err != nil {
		_ = file.Close()
		return err
	}
	if err := errors.Join(file.Sync(), file.Close()); err != nil {
		return err
	}
	return os.Link(file.Name(), destination)
}
