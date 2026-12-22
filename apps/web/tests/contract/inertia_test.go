package contract_test

import (
	"encoding/json"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path"
	"slices"
	"strconv"
	"strings"
	"testing"
)

type manifestEntry struct {
	File           string   `json:"file"`
	DynamicImports []string `json:"dynamicImports"`
}

func TestGoInertiaPagesAreInTheBuiltReactResolver(t *testing.T) {
	web := os.DirFS("../..")
	const build = "public/build"
	payload, err := fs.ReadFile(web, build+"/manifest.json")
	if err != nil {
		t.Fatalf("Read the Vite manifest (run npm run build first): %v", err)
	}
	var manifest map[string]manifestEntry
	if err := json.Unmarshal(payload, &manifest); err != nil {
		t.Fatal(err)
	}
	resolver := manifest["app.tsx"].DynamicImports
	fileSet := token.NewFileSet()
	checked := 0
	err = fs.WalkDir(web, ".", func(filename string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() {
			if filename != "." && (strings.HasPrefix(entry.Name(), ".") || slices.Contains([]string{"bootstrap", "node_modules", "public", "storage", "tests"}, entry.Name())) {
				return fs.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(filename, ".go") || strings.HasSuffix(filename, "_test.go") {
			return nil
		}
		source, err := fs.ReadFile(web, filename)
		if err != nil {
			return err
		}
		parsed, err := parser.ParseFile(fileSet, filename, source, 0)
		if err != nil {
			return err
		}
		alias := inertiaAlias(parsed)
		if alias == "" || alias == "_" {
			return nil
		}
		if alias == "." {
			t.Errorf("%s: import Inertia with a name so its rendered pages can be checked", filename)
			return nil
		}
		check := func(expression ast.Expr) {
			where := fileSet.Position(expression.Pos())
			literal, ok := expression.(*ast.BasicLit)
			if !ok || literal.Kind != token.STRING {
				t.Errorf("%s: use a literal Inertia component name so its Vite entry can be checked", where)
				return
			}
			name, err := strconv.Unquote(literal.Value)
			if err != nil {
				t.Errorf("%s: %v", where, err)
				return
			}
			checked++
			component := name + ".tsx"
			chunk := manifest[component].File
			if chunk == "" || !slices.Contains(resolver, component) {
				t.Errorf("%s: %q is not in the built app.tsx page resolver; check the component path and rebuild", where, component)
				return
			}
			if _, err := fs.Stat(web, path.Join(build, chunk)); err != nil {
				t.Errorf("%s: missing Vite chunk for %q: %v", where, component, err)
			}
		}
		ast.Inspect(parsed, func(node ast.Node) bool {
			switch node := node.(type) {
			case *ast.CallExpr:
				switch inertiaSelector(node.Fun, alias) {
				case "Render":
					if len(node.Args) == 0 {
						t.Errorf("%s: Render needs an Inertia component name", fileSet.Position(node.Pos()))
					} else {
						check(node.Args[0])
					}
				case "RenderPage":
					t.Errorf("%s: extend the Inertia contract test before using RenderPage", fileSet.Position(node.Pos()))
				}
			case *ast.CompositeLit:
				if inertiaSelector(node.Type, alias) == "Middleware" {
					for _, field := range node.Elts {
						if pair, ok := field.(*ast.KeyValueExpr); ok {
							if name, ok := pair.Key.(*ast.Ident); ok && name.Name == "ErrorPage" {
								check(pair.Value)
							}
						}
					}
				}
			}
			return true
		})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if checked == 0 {
		t.Fatal("No Go-rendered Inertia components were checked")
	}
}

func inertiaAlias(file *ast.File) string {
	for _, spec := range file.Imports {
		if spec.Path.Value == `"go.laravel.com/inertia"` {
			if spec.Name != nil {
				return spec.Name.Name
			}
			return "inertia"
		}
	}
	return ""
}

func inertiaSelector(expression ast.Expr, alias string) string {
	if selector, ok := expression.(*ast.SelectorExpr); ok {
		if qualifier, ok := selector.X.(*ast.Ident); ok && qualifier.Name == alias {
			return selector.Sel.Name
		}
	}
	return ""
}
