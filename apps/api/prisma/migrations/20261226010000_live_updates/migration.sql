-- Live updates. PostgreSQL sends a notification when a transaction commits, never before
-- and never if it rolls back, and every API process hears it. That is what a message
-- broker such as Redis would otherwise be needed for.

CREATE FUNCTION notify_library_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'seats' THEN
    PERFORM pg_notify('library_changes', json_build_object('kind', 'seat', 'id', NEW.id, 'status', NEW.status)::text);
  ELSE
    PERFORM pg_notify('library_changes', json_build_object('kind', TG_ARGV[0], 'studentId', NEW.student_id)::text);
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER seats_notify AFTER UPDATE ON "seats"
  FOR EACH ROW WHEN (OLD."status" IS DISTINCT FROM NEW."status")
  EXECUTE FUNCTION notify_library_change();

CREATE TRIGGER sessions_notify AFTER INSERT OR UPDATE ON "sessions"
  FOR EACH ROW EXECUTE FUNCTION notify_library_change('session');

CREATE TRIGGER waitlist_notify AFTER INSERT OR UPDATE ON "waitlist"
  FOR EACH ROW EXECUTE FUNCTION notify_library_change('waitlist');
