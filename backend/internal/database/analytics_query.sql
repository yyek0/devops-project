WITH period AS (
    SELECT $1::text::date AS first_day, $2::int AS days
), stages AS (
    SELECT status, rank::int
    FROM unnest(ARRAY['new','contacted','estimate','contract','building','done']) WITH ORDINALITY AS s(status, rank)
), cohort AS (
    SELECT l.id, l.status, COALESCE(NULLIF(l.source, ''), 'site') AS source, l.utm_campaign AS campaign,
           ((l.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Yekaterinburg')::date AS day
    FROM leads l CROSS JOIN period p
    WHERE l.created_at >= ((p.first_day::timestamp AT TIME ZONE 'Asia/Yekaterinburg') AT TIME ZONE 'UTC')
      AND l.created_at < (((p.first_day + p.days)::timestamp AT TIME ZONE 'Asia/Yekaterinburg') AT TIME ZONE 'UTC')
), history AS (
    SELECT e.lead_id, max(s.rank) AS furthest
    FROM cohort l JOIN lead_events e ON e.lead_id = l.id
    JOIN stages s ON s.status IN (e.old_value, e.new_value)
    WHERE e.action = 'status_changed'
    GROUP BY e.lead_id
), progress AS (
    SELECT l.*, greatest(1, s.rank, h.furthest) AS reached_rank
    FROM cohort l LEFT JOIN stages s ON s.status = l.status
    LEFT JOIN history h ON h.lead_id = l.id
), daily_totals AS (
    SELECT day, count(*) AS count FROM cohort GROUP BY day
), daily AS (
    SELECT to_char(p.first_day + i, 'YYYY-MM-DD') AS day, coalesce(d.count, 0) AS count
    FROM period p CROSS JOIN LATERAL generate_series(0, p.days - 1) i
    LEFT JOIN daily_totals d ON d.day = p.first_day + i
), sources AS (
    SELECT source, count(*) AS count FROM cohort GROUP BY source
), campaigns AS (
    SELECT campaign, count(*) AS count, count(*) FILTER (WHERE reached_rank >= 4) AS contracts
    FROM progress GROUP BY campaign
), stage_counts AS (
    SELECT s.rank, s.status, count(*) FILTER (WHERE l.status = s.status) AS count,
           count(*) FILTER (WHERE l.reached_rank >= s.rank) AS reached
    FROM stages s LEFT JOIN progress l ON l.reached_rank >= s.rank
    GROUP BY s.rank, s.status
), funnel AS (
    SELECT status, count, reached,
           round(100.0 * reached / nullif(lag(reached) OVER (ORDER BY rank), 0), 1) AS conversion, rank
    FROM stage_counts
)
SELECT (SELECT jsonb_agg(to_jsonb(d) ORDER BY day) FROM daily d),
       COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY count DESC, source) FROM sources s), '[]'::jsonb),
       COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY count DESC, campaign) FROM campaigns c), '[]'::jsonb),
       (SELECT jsonb_agg(to_jsonb(f) - 'rank' ORDER BY rank) FROM funnel f)
