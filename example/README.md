# Orbit Web

This small React project demonstrates local authentication state.

- [Login form](src/components/LoginForm.tsx) calls [login](src/api/auth.ts) and stores the result.
- [Button](src/components/Button.tsx) has a free click handler. Connect login to it in Nexus Studio.
- [Session](src/lib/session.ts) needs a User. Wiring saveSession to the same button without a User is invalid.

The login function returns a local example user. No credentials or servers are involved.
