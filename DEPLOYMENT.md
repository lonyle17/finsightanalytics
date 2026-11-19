FinSight's production frontend is served at `https://finsightanalytics.space/` and `https://www.finsightanalytics.space/`. Pushes to `main` install the locked dependencies on Node 24, lint the source, build with Vite, and verify the packaged homepage through the scoped EC2 release command. The current and previous verified releases support rollback.

The current app uses sample data bundled with the frontend. The API and database implementation described in the README are pending source delivery.
