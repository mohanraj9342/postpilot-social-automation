# PostPilot - Early Stage Project

PostPilot is an early-stage full-stack project to build an AI-assisted social media automation platform for Instagram, Facebook, and LinkedIn.

This repository is currently in startup/MVP phase. The goal right now is to build a stable foundation first, then move step by step to production readiness.

## Project Status

- Stage: MVP foundation (in progress)
- Focus: core backend APIs, frontend screens, OAuth integration, and scheduling flow
- Deployment: configuration files are present, but production hardening is still in progress

## Current Scope (What Exists Today)

The repository currently includes initial implementation for:

- Authentication and profile APIs
- AI content generation flow using Gemini
- Content scheduling API and scheduler service
- Automation rule and DM workflow APIs
- Analytics, notifications, and admin API modules
- Meta OAuth and webhook route structure
- React dashboard pages for major modules (login, dashboard, content, scheduler, automation, inbox, analytics, settings, admin)

Note: Some modules are still in iterative development and require additional testing/hardening before production use.

## In Progress

- API flow validation across all modules
- End-to-end integration testing (frontend <-> backend)
- Error handling and retry behavior improvements
- Security cleanup and secret management checks

## Planned Next Milestones

1. Complete MVP stabilization
2. Add automated tests (backend + frontend critical paths)
3. Improve observability (structured logs, health checks, failure tracing)
4. Finalize secure deployment to Render and Vercel
5. Production readiness checklist and v1 release

## Tech Stack

- Frontend: React + Vite + Tailwind CSS
- Backend: Flask + APScheduler
- Database/Auth: Supabase (PostgreSQL + Auth)
- AI: Google Gemini
- Deployment targets: Render (backend), Vercel (frontend)

## Repository Structure

- backend/: Flask API, routes, services, and database schema
- frontend/: React app and dashboard modules
- render.yaml: backend deployment configuration
- vercel.json: frontend deployment configuration

## Local Setup (Development)

1. Backend setup
   - Create backend/.env from backend/.env.example
   - Install dependencies from backend/requirements.txt
   - Run Flask app from backend/

2. Frontend setup
   - Create frontend/.env from frontend/.env.example
   - Install npm dependencies in frontend/
   - Run Vite dev server

3. Database setup
   - Apply backend/database/schema.sql in Supabase SQL editor


## Disclaimer

This project is under active development. Features and API contracts may change as the MVP evolves.
