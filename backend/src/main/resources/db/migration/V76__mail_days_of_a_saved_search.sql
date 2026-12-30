-- Each saved search has its own days of mail (1 Monday to 7 Sunday), instead of one frequency for all of a user.
ALTER TABLE alert
    ADD COLUMN mail_days       integer[] NOT NULL DEFAULT '{}',
    -- Tenders collected before are never announced
    ADD COLUMN mail_since      timestamptz,
    -- Last day a round looked at it, and last day it was in a mail
    ADD COLUMN mail_checked_on date,
    ADD COLUMN mail_sent_on    date;

UPDATE alert a SET mail_days = CASE s.alert_frequency WHEN 'DAILY' THEN '{1,2,3,4,5,6,7}'::integer[] ELSE '{1}'::integer[] END,
    mail_since = s.alerts_since, mail_checked_on = s.alerts_sent_on
FROM notification_setting s WHERE s.user_id = a.user_id AND s.alert_frequency <> 'NEVER';

ALTER TABLE notification_setting DROP COLUMN alert_frequency, DROP COLUMN alerts_since, DROP COLUMN alerts_sent_on;
