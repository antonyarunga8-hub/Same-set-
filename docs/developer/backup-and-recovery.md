# Backup and recovery

Nothing below is set up by this repository. Do it before real people use the product.

## Set up

```
gcloud firestore databases update --enable-pitr
gcloud firestore backups schedules create --database="(default)" --recurrence=daily --retention=14d
gcloud firestore backups schedules create --database="(default)" --recurrence=weekly --day-of-week=SUN --retention=12w
gcloud storage buckets update gs://YOUR_BUCKET --versioning
```

Store the signing key offline as well. It is not in any database backup.

## Restore

| What happened | Do this |
|---|---|
| A few records were damaged in the last 7 days | Read the earlier version with point-in-time recovery and write back only those |
| The database was lost | Restore the latest backup to a **new** database, check it, then point the app at it |
| Images were deleted | Restore earlier object versions |
| The signing key leaked | Follow [Security incident](../operations/security-incident.md) |
| The signing key was lost | Create a new one and keep the old public key listed. Old autographs still verify |

After a restore, deletion requests made since the backup must be repeated. Keep a list of user IDs from `account.delete` in the audit log.

## Practise

Restore to a test project every quarter. Check that ten autographs verify.
