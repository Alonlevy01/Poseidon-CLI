# Security Policy

## Security Architecture

Poseidon is designed with defense-in-depth for local and hybrid AI coding workflows:

- **Workspace Containment (`WorkspaceGuard`):** All file reads, writes, searches, and `@file` mentions are confined strictly inside the active workspace root, blocking absolute paths, `..` traversal, and secret patterns (`.env*`, `*.pem`, `*.key`, `*credentials*`, `id_rsa*`).
- **Outbound Secret Redaction (`privacy.py`):** Tool outputs are scrubbed for common API keys, bearer tokens, private key blocks, and password assignments before being sent to any LLM provider.
- **Disposable Docker Test Sandbox:** Untrusted project tests and commands run in a disposable container (`--network none`, `cap_drop=["ALL"]`, `no-new-privileges:true`, non-root user, resource caps, and zero injected secrets).
- **SSRF & Localhost Protection:** `fetch_url` blocks private, loopback, link-local, and metadata IP ranges before and after redirects. The local Web/Desktop Starlette server binds to `127.0.0.1` and restricts CORS strictly to localhost and Tauri WebView origins.
- **OS Keyring Storage:** Provider API keys are stored in the native OS Keyring (Windows Credential Manager / macOS Keychain / Linux SecretService) rather than inside project files.

## Reporting a Vulnerability

If you discover a security vulnerability in Poseidon, please **do not** open a public issue containing exploit details.

Instead, report it privately via **GitHub Security Advisories** (`Security` → `Advisories` → `Report a vulnerability` on this repository) with:
- A clear description of the vulnerability and affected component (`cli`, `web`, `desktop`, `sandbox`, or `mcp`).
- Steps to reproduce or a minimal proof-of-concept.
- Suggested remediation if you have one.

We aim to acknowledge reports within 48 hours and coordinate a fix before public disclosure.
