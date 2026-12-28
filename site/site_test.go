package site

import (
	"bytes"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBuild(t *testing.T) {
	dir := t.TempDir()
	if err := Build(dir); err != nil {
		t.Fatal(err)
	}
	want, err := fs.ReadFile(Files(), "index.html")
	if err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(filepath.Join(dir, "index.html")) //nolint:gosec // pasta temporária do teste
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, want) {
		t.Error("index.html saiu diferente")
	}
	if Build(dir) == nil {
		t.Error("escrever por cima de um site existente devia falhar")
	}
}

// O Pages não deixa definir cabeçalhos: cada página traz a sua CSP, sem connect-src.
func TestCSP(t *testing.T) {
	err := fs.WalkDir(Files(), ".", func(path string, _ fs.DirEntry, err error) error {
		if err != nil || !strings.HasSuffix(path, ".html") {
			return err
		}
		page, err := fs.ReadFile(Files(), path)
		if err != nil {
			return err
		}
		if !strings.Contains(string(page), `<meta http-equiv="Content-Security-Policy" content="default-src 'none';`) {
			t.Errorf("%s não tem CSP", path)
		}
		if strings.Contains(string(page), "connect-src") {
			t.Errorf("%s pode falar com outros servidores", path)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
