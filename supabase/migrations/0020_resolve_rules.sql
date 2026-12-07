-- Free-text resolution rules a manager writes for a market (what makes each
-- outcome win), shown in the market's "כללים ופרטים" section.
alter table questions add column if not exists resolve_rules text;
