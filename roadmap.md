# Charm

- [x] Design system, navigation and local demo data
- [x] Overview and day/week/month appointment calendar
- [x] Client, team and service management
- [x] Finance, reports and salon settings
- [x] Business-rule tests and end-to-end desktop/mobile screen checks
- [x] GitHub/Vercel deployment guidance (actual external deployment not requested)
- [x] Final review and save
- [x] Proportional commission and manual-price reconciliation
- [x] Local audit trail, stock replenishment suggestions, and confirmations for financial/stock actions
- [x] Global search shortcut and lookup across clients, appointments, services, professionals, and products
- [x] Agenda shortcuts for opening a command and rescheduling
- [x] Read-only data review for overlaps, stale appointments, duplicate contacts, stock, and financial links
- [x] Supabase schema prepared with tenant membership, RLS, and versioned atomic workspace RPCs
- [ ] Implement Supabase Auth, salon onboarding/local-data import, and the remote repository adapter before enabling cloud persistence
- [ ] Before production data and login: define salon tenant isolation, roles (owner, reception, professional, finance), least-privilege access, audit actor identity, backups/retention, and migration from local browser storage
- [ ] Implement authenticated server-side authorization and salon-scoped persistence together; never rely on hiding UI controls for access security
