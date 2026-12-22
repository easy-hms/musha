package platform

import (
	"embed"
	"io/fs"
)

//go:embed views
var files embed.FS

var views, _ = fs.Sub(files, "views")
