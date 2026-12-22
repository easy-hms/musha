package main

import (
	"fmt"
	"os"

	laravel "go.laravel.com"

	"app/platform"
)

func main() {
	if len(os.Args) == 2 {
		var err error
		switch os.Args[1] {
		case "desktop:settings":
			err = platform.DesktopSettings(os.Stdout)
		case "desktop:serve":
			err = platform.ServeDesktop(os.Stdin)
		default:
			laravel.Run(platform.Options())
		}
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	laravel.Run(platform.Options())
}
