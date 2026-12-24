package patients

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"
	"unicode/utf8"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/features/clinic"
	"app/features/users"
)

const maxReferralDocumentSize = 8 << 20

type referralDocument struct {
	ID         uuid.UUID `json:"id"`
	ReferralID uuid.UUID `json:"referralId" db:"referral_id"`
	Name       string    `json:"name"`
	Extension  string    `json:"-"`
	Content    []byte    `json:"-"`
}

func referralDocuments(patientID uuid.UUID) *db.Query {
	return db.Table("referral_documents").Join("patient_referrals", "patient_referrals.id", "=", "referral_documents.referral_id").
		WhereEq("patient_referrals.patient_id", patientID)
}

func storeReferralDocument(request *web.Request) *web.Response {
	patient, entry, failure := intakeEntry(request)
	if failure != nil {
		return failure
	}
	form, err := request.Bind[struct {
		Document *web.Upload `json:"document"`
	}]()
	if err != nil {
		return web.Fail(err)
	}
	if form.Document == nil || form.Document.Size < 1 || form.Document.Size > maxReferralDocumentSize {
		return web.Invalid("document", "Choose a PDF, JPEG, or PNG no larger than 8 MB.")
	}
	extension := map[string]string{"application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png"}[form.Document.ContentType()]
	if extension == "" {
		return web.Invalid("document", "Only PDF, JPEG, and PNG documents are accepted.")
	}
	name := strings.TrimSpace(form.Document.Name)
	if name == "" || utf8.RuneCountInString(name) > 180 {
		return web.Invalid("document", "Use a file name between 1 and 180 characters.")
	}
	file, err := form.Document.Open()
	if err != nil {
		return web.Fail(err)
	}
	defer file.Close()
	content, err := io.ReadAll(io.LimitReader(file, maxReferralDocumentSize+1))
	if err != nil {
		return web.Fail(err)
	}
	if len(content) > maxReferralDocumentSize {
		return web.Invalid("document", "The document exceeds 8 MB.")
	}
	actor := users.CurrentUser(request).ID
	err = activePatientWrite(request, patient.ID, func(ctx context.Context) error {
		if _, err := intakeRecords("patient_referrals", patient.ID).WhereEq("id", entry).Value[uuid.UUID](ctx, "id"); err != nil {
			return err
		}
		return db.Table("referral_documents").Insert(ctx, db.Values{
			"id": uuid.NewV7(), "referral_id": entry, "name": name, "extension": extension, "content": content, "recorded_by": actor, "created_at": time.Now().UTC(),
		})
	})
	if errors.Is(err, sql.ErrNoRows) {
		return web.Abort(404)
	}
	if err != nil {
		return patientWriteFailure(err)
	}
	inertia.Flash(request, "notice", "Private referral document attached.")
	return web.RedirectRoute("patients.show", patient.ID)
}

func downloadReferralDocument(request *web.Request) *web.Response {
	patient, entry, failure := intakeEntry(request)
	if failure != nil {
		return failure
	}
	documentID, err := clinic.PathID(request, "document")
	if err != nil {
		return web.Fail(err)
	}
	document, err := referralDocuments(patient.ID).WhereEq("referral_documents.id", documentID).
		WhereEq("referral_documents.referral_id", entry).Select("referral_documents.*").First[referralDocument](request)
	if err != nil {
		return bookingFailure(err)
	}
	return web.Attachment(fmt.Sprintf("referral-document-%s.%s", document.ID, document.Extension), bytes.NewReader(document.Content)).
		WithHeader("Content-Type", "application/octet-stream").WithHeader("Cache-Control", "private, no-store").
		WithHeader("X-Content-Type-Options", "nosniff")
}
