from services.api.main import app
from services.api.data import ROOT, meta
from sqlalchemy.dialects.postgresql import dialect
from sqlalchemy.schema import CreateTable, CreateIndex
import json

(ROOT / "packages/contracts/openapi.json").write_text(
    json.dumps(app.openapi(), indent=2), encoding="utf-8"
)
sql = []
for t in meta.sorted_tables:
    for stmt in [CreateTable(t)] + [
        CreateIndex(i) for i in sorted(t.indexes, key=lambda i: i.name)
    ]:
        sql.append(str(stmt.compile(dialect=dialect())).strip() + ";")
(ROOT / "infra/001_initial.sql").write_text("\n\n".join(sql) + "\n", encoding="utf-8")
