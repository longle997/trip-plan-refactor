from collections.abc import Sequence

from .database import PostgresDatabase
from ..models.agent import Location, LocationSource


def _location(row: dict) -> Location:
    return Location(
        id=row["id"],
        name=row["name"],
        category=row["category"],
        city=row["city"],
        lat=row["lat"],
        lng=row["lng"],
        mapUrl=row["map_url"],
        source=LocationSource(
            kind=row["source_kind"],
            provider=row["provider"],
            providerId=row["provider_id"],
            attribution=row["attribution"],
            verifiedAt=row["verified_at"],
        ),
        estimatedPriceVnd=row["estimated_price_vnd"],
        openingHours=row["opening_hours"],
        tags=list(row["tags"] or []),
        popularityScore=row["popularity_score"],
        popularityBasis=row["popularity_basis"],
        active=row["active"],
    )


class LocationCatalogRepository:
    def __init__(self, db: PostgresDatabase):
        self.db = db

    def get(self, location_id: str) -> Location | None:
        with self.db.connect(snapshot=True) as conn:
            row = conn.execute(
                "SELECT * FROM location_catalog WHERE id = %s AND active", (location_id,)
            ).fetchone()
        return _location(row) if row else None

    def search(
        self, destination: str, query: str, category: str | None, tags: Sequence[str], limit: int, offset: int,
    ) -> tuple[list[Location], bool]:
        folded = "%" + destination.casefold() + "%"
        tokens = [part for part in query.casefold().split() if part][:8]
        with self.db.connect(snapshot=True) as conn:
            rows = conn.execute(
                """
                SELECT * FROM location_catalog
                 WHERE active
                   AND lower(city) LIKE %s
                   AND (%s::text IS NULL OR category = %s)
                   AND (%s = 0 OR (
                        SELECT bool_and(
                            lower(name) LIKE '%%' || token || '%%'
                            OR EXISTS (
                                SELECT 1 FROM unnest(tags) AS tag WHERE lower(tag) LIKE '%%' || token || '%%'
                            )
                        ) FROM unnest(%s::text[]) AS token
                   ))
                 ORDER BY
                   CASE WHEN %s::text IS NOT NULL AND category = %s THEN 0 ELSE 1 END,
                   CASE WHEN %s::text[] <> '{}' AND tags && %s::text[] THEN 0 ELSE 1 END,
                   name, id
                 LIMIT %s OFFSET %s
                """,
                (
                    folded, category, category, len(tokens), tokens,
                    category, category, list(tags), list(tags),
                    limit + 1, offset,
                ),
            ).fetchall()
        extra = len(rows) > limit
        return [_location(row) for row in rows[:limit]], extra
