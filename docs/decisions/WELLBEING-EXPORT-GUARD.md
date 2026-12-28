# WELLBEING-EXPORT-GUARD — inner records stay out of plain phone exports (owner approval, 2026-12-22)

Owner approval 2026-12-22 (wellbeing plan picks; design notes are private). Built 2026-12-23.

1. **Plain exports leave inner records out.** A backup exported or shared from the phone (EXPORT, SHARE, and the
   automatic backup's share sheet) leaves the inner tables out (`INNER_TABLES` in `src/persistence/backup.ts`) and
   names that at the top of the file (`beyondInnerLeftOut`). The inner tables are Inside entries, tool cards and
   notes between sessions (added with INSIDE-005).
2. **The encrypted Drive backup carries them whole.** It is encrypted on the phone before upload, as before.
3. **Restoring a plain file keeps the phone's inner records.** Everything the file carries is replaced as before; the
   inner tables are neither cleared nor filled. This is the one exception to replace-only restore, because the file
   holds none of them. The mark can't keep any other table. Kept records may name a day the restore removed.
4. **The copy taken before a restore is whole** whenever the restore will replace inner records (a whole or historical
   backup), so a copy of them exists; that copy is a plain file on the phone.
5. **Next (done in 6):** a way to include inner records in an export, encrypted with the Drive passphrase.
6. **Built (INSIDE-009, Dec 25):** BACKUP WITH INSIDE, ENCRYPTED under BACKUP makes the whole backup, inner records
   included, as one `.beyond` file locked with the Drive backup key (shown only once that key exists). RESTORE
   recognises such a file and asks for the passphrase or recovery code before the usual preview. BEYOND sends it
   nowhere; the share menu or a download hands it to him.
