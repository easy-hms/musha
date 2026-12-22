package main

import (
	laravel "go.laravel.com"

	"app/platform"
)

func main() {
	laravel.Run(platform.Options())
}
