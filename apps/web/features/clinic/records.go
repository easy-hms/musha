package clinic

import (
	"net/http"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/web"
)

// NextNumber is the clinic's next display number for a numbered table, such as
// "Patient #142". It is computed inside the INSERT, so it is taken in the same write.
func NextNumber(table string) db.Expr {
	return db.Raw("(SELECT COALESCE(MAX(number), 0) + 1 FROM " + table + ")")
}

// PathID reads a UUID route parameter. A malformed one is a 404, as with PathInt.
func PathID(request *web.Request, name string) (uuid.UUID, error) {
	id, err := uuid.Parse(request.PathValue(name))
	if err != nil {
		return uuid.UUID{}, &web.Error{Status: http.StatusNotFound}
	}
	return id, nil
}
