# Lives in src/ because Vercel (like `docker build .` here) uses the Dockerfile's own directory as the
# build context: src/ holds exactly the four production projects, so tests and the frontend stay out
# of the image. Local build: `docker build -t chronos-api src/`.
# The base images are pinned by digest; Dependabot proposes the new one when .NET is patched.
FROM mcr.microsoft.com/dotnet/sdk:10.0@sha256:20ea3ff66cb468380b277c332b64cf816a385e44179a11f43fbd9385de4b0f60 AS build
WORKDIR /src

# Restore against project files only, so source edits don't invalidate the restore layer.
COPY Chronos.Domain/Chronos.Domain.csproj Chronos.Domain/
COPY Chronos.Application/Chronos.Application.csproj Chronos.Application/
COPY Chronos.Infrastructure/Chronos.Infrastructure.csproj Chronos.Infrastructure/
COPY Chronos.Api/Chronos.Api.csproj Chronos.Api/
RUN dotnet restore Chronos.Api/Chronos.Api.csproj

COPY . .
RUN dotnet publish Chronos.Api/Chronos.Api.csproj -c Release -o /app --no-restore /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0@sha256:482bca7e7729e4a3231f67968b91a9ae167943e8d9f1c9b3e8f4ec0216c3afeb
WORKDIR /app
COPY --from=build /app .

# Deployed instances always run against PostgreSQL (Supabase). ConnectionStrings__PostgreSql and
# Jwt__SigningKey must come from the platform's secret store -- Program.cs refuses to start
# without a signing key outside Development.
ENV ASPNETCORE_ENVIRONMENT=Production \
    DatabaseProvider=PostgreSql

USER $APP_UID
EXPOSE 8080
# Vercel's container runtime (and most PaaS) tell the process which port to bind via $PORT.
CMD ["sh", "-c", "exec dotnet Chronos.Api.dll --urls http://0.0.0.0:${PORT:-8080}"]
