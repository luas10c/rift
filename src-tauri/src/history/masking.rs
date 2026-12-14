use regex::Regex;
use std::sync::OnceLock;

const SENSITIVE_COLUMNS: &[&str] = &[
    "sha_pass_hash",
    "password",
    "passwd",
    "salt",
    "verifier",
    "sessionkey",
    "session_key",
    "totp_secret",
    "token_key",
    "pass_hash",
];

fn assignment_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        let cols = SENSITIVE_COLUMNS.join("|");
        Regex::new(&format!(
            r"(?i)(`?(?:{cols})`?\s*=\s*)(?:'(?:''|\\.|[^'])*'|0x[0-9a-fA-F]+|X'[0-9a-fA-F]*')"
        ))
        .expect("valid assignment regex")
    })
}

fn insert_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?is)\bINSERT\s+(?:IGNORE\s+)?INTO\s+[^\s(]+\s*\(([^)]+)\)\s*VALUES\s*")
            .expect("valid insert regex")
    })
}

fn url_cred_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?i)(mysql://[^:\s/]+:)[^@\s/]+(@)").expect("valid mysql url regex")
    })
}

fn kv_secret_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r#"(?i)\b(password|passwd|pwd|secret|token)\s*=\s*([^\s;,'"]+|'[^']*'|"[^"]*")"#)
            .expect("valid kv secret regex")
    })
}

pub fn scrub_credentials_text(raw: &str) -> String {
    let step1 = url_cred_regex().replace_all(raw, "$1***$2");
    kv_secret_regex().replace_all(&step1, "$1=***").into_owned()
}

pub fn truncate_sql(sql: &str, max_bytes: usize) -> (String, bool) {
    if sql.len() <= max_bytes {
        return (sql.to_string(), false);
    }
    let suffix = "\n-- [truncated]";
    let budget = max_bytes.saturating_sub(suffix.len());
    let mut end = budget.min(sql.len());
    while end > 0 && !sql.is_char_boundary(end) {
        end -= 1;
    }
    let mut out = String::with_capacity(end + suffix.len());
    out.push_str(&sql[..end]);
    out.push_str(suffix);
    (out, true)
}

fn is_sensitive_col_name(col: &str) -> bool {
    let cleaned = col
        .trim()
        .trim_matches('`')
        .trim_matches('"')
        .to_ascii_lowercase();
    let leaf = cleaned.rsplit('.').next().unwrap_or(&cleaned);
    SENSITIVE_COLUMNS.contains(&leaf)
}

fn split_csv_respecting_quotes(raw: &str) -> Vec<(usize, usize)> {
    let bytes = raw.as_bytes();
    let mut spans = Vec::new();
    let mut start = 0usize;
    let mut i = 0usize;
    let mut depth = 0i32;
    let mut in_single = false;
    let mut in_double = false;

    while i < bytes.len() {
        let b = bytes[i];
        if in_single {
            if b == b'\\' && i + 1 < bytes.len() {
                i += 2;
                continue;
            }
            if b == b'\'' {
                if i + 1 < bytes.len() && bytes[i + 1] == b'\'' {
                    i += 2;
                    continue;
                }
                in_single = false;
            }
        } else if in_double {
            if b == b'\\' && i + 1 < bytes.len() {
                i += 2;
                continue;
            }
            if b == b'"' {
                in_double = false;
            }
        } else {
            match b {
                b'\'' => in_single = true,
                b'"' => in_double = true,
                b'(' => depth += 1,
                b')' => depth = (depth - 1).max(0),
                b',' if depth == 0 => {
                    spans.push((start, i));
                    start = i + 1;
                }
                _ => {}
            }
        }
        i += 1;
    }
    spans.push((start, bytes.len()));
    spans
}

fn find_matching_paren(s: &str, open_idx: usize) -> Option<usize> {
    let bytes = s.as_bytes();
    let mut i = open_idx + 1;
    let mut depth = 1i32;
    let mut in_single = false;
    let mut in_double = false;

    while i < bytes.len() {
        let b = bytes[i];
        if in_single {
            if b == b'\\' && i + 1 < bytes.len() {
                i += 2;
                continue;
            }
            if b == b'\'' {
                if i + 1 < bytes.len() && bytes[i + 1] == b'\'' {
                    i += 2;
                    continue;
                }
                in_single = false;
            }
        } else if in_double {
            if b == b'\\' && i + 1 < bytes.len() {
                i += 2;
                continue;
            }
            if b == b'"' {
                in_double = false;
            }
        } else {
            match b {
                b'\'' => in_single = true,
                b'"' => in_double = true,
                b'(' => depth += 1,
                b')' => {
                    depth -= 1;
                    if depth == 0 {
                        return Some(i);
                    }
                }
                _ => {}
            }
        }
        i += 1;
    }
    None
}

fn mask_insert_values_section(sql: &str) -> String {
    let Some(caps) = insert_regex().captures(sql) else {
        return sql.to_string();
    };
    let full_match = caps.get(0).expect("insert match");
    let cols_raw = caps.get(1).expect("cols match").as_str();
    let sensitive_indices: Vec<usize> = cols_raw
        .split(',')
        .enumerate()
        .filter_map(|(idx, col)| is_sensitive_col_name(col).then_some(idx))
        .collect();

    if sensitive_indices.is_empty() {
        return sql.to_string();
    }

    let mut out = String::with_capacity(sql.len());
    out.push_str(&sql[..full_match.end()]);
    let mut cursor = full_match.end();

    loop {
        let rest = &sql[cursor..];
        let trimmed_offset = rest.len() - rest.trim_start().len();
        out.push_str(&rest[..trimmed_offset]);
        cursor += trimmed_offset;

        if !sql[cursor..].starts_with('(') {
            break;
        }
        let Some(close_idx) = find_matching_paren(sql, cursor) else {
            break;
        };

        let tuple_inner = &sql[cursor + 1..close_idx];
        let spans = split_csv_respecting_quotes(tuple_inner);
        out.push('(');
        for (idx, (s, e)) in spans.iter().enumerate() {
            if idx > 0 {
                out.push(',');
            }
            let slice = &tuple_inner[*s..*e];
            let trimmed = slice.trim();
            if sensitive_indices.contains(&idx)
                && trimmed != "?"
                && !trimmed.eq_ignore_ascii_case("null")
            {
                let lead_ws = slice.len() - slice.trim_start().len();
                let trail_ws = slice.len() - slice.trim_end().len();
                out.push_str(&slice[..lead_ws]);
                out.push_str("'***'");
                out.push_str(&slice[slice.len() - trail_ws..]);
            } else {
                out.push_str(slice);
            }
        }
        out.push(')');
        cursor = close_idx + 1;

        let after = &sql[cursor..];
        let ws = after.len() - after.trim_start().len();
        if after[ws..].starts_with(',') {
            out.push_str(&after[..ws + 1]);
            cursor += ws + 1;
        } else {
            break;
        }
    }

    out.push_str(&sql[cursor..]);
    out
}

pub fn mask_sensitive_sql(sql: &str) -> String {
    let step1 = mask_insert_values_section(sql);
    let step2 = assignment_regex().replace_all(&step1, "$1'***'");
    scrub_credentials_text(&step2)
}

fn table_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(
            r#"(?is)(?:\bUPDATE\s+(?:IGNORE\s+)?|\bDELETE\s+FROM\s+|\bINSERT\s+(?:IGNORE\s+)?INTO\s+|\bFROM\s+)([`"]?[A-Za-z0-9_]+[`"]?(?:\s*\.\s*[`"]?[A-Za-z0-9_]+[`"]?)?)"#,
        )
        .expect("valid table regex")
    })
}

fn clause_boundary_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?is)^\b(ORDER\s+BY|GROUP\s+BY|HAVING|LIMIT|OFFSET|FOR\s+UPDATE|LOCK\s+IN|RETURNING|UNION|ON\s+DUPLICATE)\b")
            .expect("valid clause boundary regex")
    })
}

fn normalize_where_text(raw: &str) -> Option<String> {
    let stripped = raw.replace('`', "");
    let collapsed = stripped.split_whitespace().collect::<Vec<_>>().join(" ");
    let op_re = {
        static OP_RE: OnceLock<Regex> = OnceLock::new();
        OP_RE.get_or_init(|| Regex::new(r"\s*(=|!=|<>|<=|>=|<|>)\s*").expect("valid op regex"))
    };
    let spaced = op_re.replace_all(&collapsed, " $1 ");
    let trimmed = spaced
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .trim_end_matches(';')
        .trim()
        .to_string();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed)
    }
}

fn extract_top_level_where(sql: &str) -> Option<String> {
    let bytes = sql.as_bytes();
    let mut i = 0usize;
    let mut depth = 0i32;
    let mut in_single = false;
    let mut in_double = false;
    let mut in_backtick = false;
    let mut where_start: Option<usize> = None;

    while i < bytes.len() {
        let b = bytes[i];
        if in_single {
            if b == b'\\' && i + 1 < bytes.len() {
                i += 2;
                continue;
            }
            if b == b'\'' {
                if i + 1 < bytes.len() && bytes[i + 1] == b'\'' {
                    i += 2;
                    continue;
                }
                in_single = false;
            }
            i += 1;
            continue;
        }
        if in_double {
            if b == b'\\' && i + 1 < bytes.len() {
                i += 2;
                continue;
            }
            if b == b'"' {
                in_double = false;
            }
            i += 1;
            continue;
        }
        if in_backtick {
            if b == b'`' {
                in_backtick = false;
            }
            i += 1;
            continue;
        }

        // Skip SQL line and block comments when outside quotes
        if b == b'-' && i + 1 < bytes.len() && bytes[i + 1] == b'-' {
            while i < bytes.len() && bytes[i] != b'\n' {
                i += 1;
            }
            continue;
        }
        if b == b'/' && i + 1 < bytes.len() && bytes[i + 1] == b'*' {
            i += 2;
            while i + 1 < bytes.len() && !(bytes[i] == b'*' && bytes[i + 1] == b'/') {
                i += 1;
            }
            i = (i + 2).min(bytes.len());
            continue;
        }

        match b {
            b'\'' => in_single = true,
            b'"' => in_double = true,
            b'`' => in_backtick = true,
            b'(' => depth += 1,
            b')' => depth = (depth - 1).max(0),
            b';' if depth == 0 && where_start.is_some() => {
                let start = where_start.expect("where_start");
                return normalize_where_text(&sql[start..i]);
            }
            _ => {
                if depth == 0 && sql.is_char_boundary(i) {
                    let prev_ok =
                        i == 0 || !(bytes[i - 1].is_ascii_alphanumeric() || bytes[i - 1] == b'_');
                    if prev_ok {
                        if where_start.is_none()
                            && i + 5 <= bytes.len()
                            && bytes[i..i + 5].eq_ignore_ascii_case(b"WHERE")
                        {
                            let next_ok = i + 5 == bytes.len()
                                || !(bytes[i + 5].is_ascii_alphanumeric() || bytes[i + 5] == b'_');
                            if next_ok {
                                where_start = Some(i + 5);
                                i += 5;
                                continue;
                            }
                        } else if let Some(start) = where_start {
                            if clause_boundary_regex().is_match(&sql[i..]) {
                                return normalize_where_text(&sql[start..i]);
                            }
                        }
                    }
                }
            }
        }
        i += 1;
    }

    where_start.and_then(|start| normalize_where_text(&sql[start..]))
}

pub fn extract_sql_context(sql: &str) -> (Option<String>, Option<String>) {
    let table = table_regex().captures(sql).and_then(|caps| {
        let raw = caps.get(1)?.as_str();
        let cleaned = raw
            .split('.')
            .next_back()
            .unwrap_or(raw)
            .trim()
            .trim_matches(|c| c == '`' || c == '"');
        (!cleaned.is_empty()).then(|| cleaned.to_string())
    });
    let where_sig = extract_top_level_where(sql);
    (table, where_sig)
}

#[cfg(test)]
mod tests {
    use super::extract_sql_context;

    #[test]
    fn extract_sql_context_handles_multibyte_utf8_without_panicking() {
        let sql = "UPDATE item_template SET name = 'Espada Ção — Меч ⚔️' WHERE entry = 123";
        let (table, where_sig) = extract_sql_context(sql);
        assert_eq!(table.as_deref(), Some("item_template"));
        assert_eq!(where_sig.as_deref(), Some("entry = 123"));

        // Non-quoted multi-byte identifier/comment right before a 5-byte boundary
        let sql_utf8_ident = "SELECT ações_é_ü FROM item_template WHERE entry = 42";
        let (_, where_sig2) = extract_sql_context(sql_utf8_ident);
        assert_eq!(where_sig2.as_deref(), Some("entry = 42"));
    }
}
