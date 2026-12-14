use time::format_description::well_known::Rfc3339;
use time::macros::format_description;
use time::{OffsetDateTime, UtcOffset};

/// Returns the current UTC timestamp formatted as RFC 3339.
pub fn now_rfc3339() -> String {
    format_rfc3339(OffsetDateTime::now_utc())
}

/// Formats an [`OffsetDateTime`] in UTC as RFC 3339.
pub fn format_rfc3339(dt: OffsetDateTime) -> String {
    dt.to_offset(UtcOffset::UTC)
        .format(&Rfc3339)
        .unwrap_or_else(|_| dt.unix_timestamp().to_string())
}

/// Returns a compact UTC timestamp (`YYYYMMDDHHMMSS`) for backup filenames.
pub fn compact_utc_timestamp() -> String {
    let fmt = format_description!("[year][month][day][hour][minute][second]");
    let now = OffsetDateTime::now_utc();
    now.format(fmt)
        .unwrap_or_else(|_| now.unix_timestamp().to_string())
}
