---
'@adminium/server': patch
'@adminium/meta': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
'@adminium/docs': patch
---

**Uploads the server's operator checks before they are served.** With `ADMINIUM_PACKAGE_REVIEW=operator` (off by default, so an ordinary server is unchanged), a package uploaded by hand is held until the operator passes its bytes on the operator endpoint (`GET /api/v1/operator/packages`, `POST …/packages/<id>/verdict` naming the package's `sha512`). A held version cannot be installed or updated to, so the version that is live stays live; an installed package with no verdict (restored from an archive, put back after a redeploy, installed before the switch) is not drawn for visitors, and its dashboard code reaches only the installation's admins. Each held package is told to the operator in a signed `package.uploaded` event, and a held skin can be looked at through a one-use preview ticket on `ADMINIUM_PREVIEW_ORIGIN` only. Under trial mode and the hosted profile, uploads without server code are allowed while the switch is on; a package with a part that would run on the server is refused with `SERVER_CODE_NOT_ALLOWED`, and uploads are capped per day (`ADMINIUM_PACKAGE_UPLOADS_PER_DAY`, 10 by default, `UPLOAD_LIMIT_REACHED`). The public content the operator reads lists the skin packages attached to customer sides with their files. Verdicts are never archived.
