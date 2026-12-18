use serde::{Deserialize, Serialize};
use std::fs;
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, RunEvent, State};
use tauri_plugin_dialog::DialogExt;

#[cfg(windows)]
use std::os::windows::io::AsRawHandle;
#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct DesktopWorkspaceConfig {
    last_workspace: Option<String>,
    recent_workspaces: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BackendInfo {
    pub url: String,
    pub ws_url: String,
    pub port: u16,
    pub workspace: String,
    pub ready: bool,
    pub needs_workspace_picker: bool,
    pub recent_workspaces: Vec<String>,
}

#[cfg(windows)]
struct JobGuard(isize);

#[cfg(windows)]
impl Drop for JobGuard {
    fn drop(&mut self) {
        if self.0 != 0 {
            unsafe {
                windows_sys::Win32::Foundation::CloseHandle(
                    self.0 as windows_sys::Win32::Foundation::HANDLE,
                );
            }
        }
    }
}

struct BackendState {
    port: u16,
    workspace: Mutex<PathBuf>,
    needs_workspace_picker: bool,
    recent_workspaces: Mutex<Vec<String>>,
    child: Mutex<Option<Child>>,
    #[cfg(windows)]
    _job: Mutex<Option<JobGuard>>,
}

impl BackendState {
    fn info(&self, ready: bool) -> BackendInfo {
        let ws = self
            .workspace
            .lock()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        let recent = self
            .recent_workspaces
            .lock()
            .map(|v| v.clone())
            .unwrap_or_default();
        BackendInfo {
            url: format!("http://127.0.0.1:{}", self.port),
            ws_url: format!("ws://127.0.0.1:{}/ws", self.port),
            port: self.port,
            workspace: ws,
            ready,
            needs_workspace_picker: self.needs_workspace_picker,
            recent_workspaces: recent,
        }
    }

    fn shutdown(&self) {
        let shutdown_url = format!("http://127.0.0.1:{}/api/shutdown", self.port);
        let agent = ureq::AgentBuilder::new()
            .timeout(Duration::from_millis(600))
            .build();
        let _ = agent.post(&shutdown_url).call();

        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                let deadline = Instant::now() + Duration::from_millis(800);
                loop {
                    match child.try_wait() {
                        Ok(Some(_)) => break,
                        Ok(None) if Instant::now() < deadline => {
                            std::thread::sleep(Duration::from_millis(50));
                        }
                        _ => {
                            let _ = child.kill();
                            let _ = child.wait();
                            break;
                        }
                    }
                }
            }
        }
    }
}

fn find_free_loopback_port() -> Result<u16, String> {
    let listener = TcpListener::bind(("127.0.0.1", 0))
        .map_err(|e| format!("Failed to allocate local port: {e}"))?;
    listener
        .local_addr()
        .map(|addr| addr.port())
        .map_err(|e| format!("Failed to read local port: {e}"))
}

fn is_poseidon_repo(dir: &Path) -> bool {
    dir.join("src")
        .join("poseidon")
        .join("web")
        .join("server.py")
        .is_file()
}

fn discover_repo_root() -> Option<PathBuf> {
    if let Ok(env_root) = std::env::var("POSEIDON_REPO_ROOT") {
        let p = PathBuf::from(env_root);
        if is_poseidon_repo(&p) {
            return Some(p);
        }
    }

    let mut seeds = Vec::new();
    if let Ok(cwd) = std::env::current_dir() {
        seeds.push(cwd);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            seeds.push(parent.to_path_buf());
        }
    }
    // Compile-time fallback to the source repository root (`desktop/src-tauri` -> `../..`).
    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    seeds.push(manifest_dir);

    for seed in seeds {
        let mut cur = Some(seed.as_path());
        while let Some(dir) = cur {
            if is_poseidon_repo(dir) {
                return Some(dir.to_path_buf());
            }
            cur = dir.parent();
        }
    }
    None
}

fn resolve_python_executable(repo_root: Option<&Path>) -> PathBuf {
    if let Ok(custom) = std::env::var("POSEIDON_PYTHON") {
        let p = PathBuf::from(custom);
        if p.is_file() {
            return p;
        }
    }
    if let Some(root) = repo_root {
        let venv_win = root.join(".venv").join("Scripts").join("python.exe");
        if venv_win.is_file() {
            return venv_win;
        }
        let venv_unix = root.join(".venv").join("bin").join("python");
        if venv_unix.is_file() {
            return venv_unix;
        }
    }
    PathBuf::from("python")
}

#[cfg(windows)]
fn attach_kill_on_close_job(child: &Child) -> Option<JobGuard> {
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
        SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };

    unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if job.is_null() {
            return None;
        }
        let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        let ok_set = SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            &info as *const _ as *const _,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        );
        if ok_set == 0 {
            windows_sys::Win32::Foundation::CloseHandle(job);
            return None;
        }
        let proc_handle = child.as_raw_handle() as windows_sys::Win32::Foundation::HANDLE;
        if AssignProcessToJobObject(job, proc_handle) == 0 {
            windows_sys::Win32::Foundation::CloseHandle(job);
            return None;
        }
        Some(JobGuard(job as isize))
    }
}

fn spawn_backend(port: u16, workspace: &Path) -> Result<(Child, Option<isize>), String> {
    let repo_root = discover_repo_root();
    let python_exe = resolve_python_executable(repo_root.as_deref());

    let mut cmd = Command::new(&python_exe);
    cmd.args([
        "-m",
        "poseidon.web",
        "--workspace",
        &workspace.to_string_lossy(),
        "--host",
        "127.0.0.1",
        "--port",
        &port.to_string(),
        "--keep-alive",
    ]);

    if let Some(root) = &repo_root {
        cmd.current_dir(root);
        let src_dir = root.join("src");
        let existing_pp = std::env::var("PYTHONPATH").unwrap_or_default();
        let joined_pp = if existing_pp.is_empty() {
            src_dir.to_string_lossy().to_string()
        } else {
            format!("{};{existing_pp}", src_dir.to_string_lossy())
        };
        cmd.env("PYTHONPATH", joined_pp);
    }

    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let child = cmd.spawn().map_err(|e| {
        format!(
            "Failed to start Poseidon Python backend ({}): {e}",
            python_exe.display()
        )
    })?;

    #[cfg(windows)]
    let job_raw = attach_kill_on_close_job(&child).map(|j| {
        let raw = j.0;
        std::mem::forget(j);
        raw
    });
    #[cfg(not(windows))]
    let job_raw = None;

    Ok((child, job_raw))
}

fn probe_backend_once(port: u16) -> bool {
    let url = format!("http://127.0.0.1:{port}/api/health");
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_millis(1000))
        .build();
    matches!(agent.get(&url).call(), Ok(resp) if resp.status() == 200)
}

#[tauri::command]
fn get_backend_info(state: State<'_, BackendState>) -> BackendInfo {
    state.info(probe_backend_once(state.port))
}

#[tauri::command]
async fn ensure_backend_ready(state: State<'_, BackendState>) -> Result<BackendInfo, String> {
    let port = state.port;
    let info = state.info(true);

    let deadline = Instant::now() + Duration::from_secs(20);
    while Instant::now() < deadline {
        if probe_backend_once(port) {
            return Ok(info);
        }
        if let Ok(mut guard) = state.child.lock() {
            if let Some(child) = guard.as_mut() {
                if let Ok(Some(status)) = child.try_wait() {
                    return Err(format!(
                        "Poseidon backend exited unexpectedly with status: {status}"
                    ));
                }
            }
        }
        std::thread::sleep(Duration::from_millis(120));
    }
    Err("Timed out waiting for Poseidon local backend on 127.0.0.1".to_string())
}

fn desktop_config_path() -> PathBuf {
    let base = std::env::var("APPDATA")
        .or_else(|_| std::env::var("XDG_CONFIG_HOME"))
        .map(PathBuf::from)
        .or_else(|_| {
            std::env::var("USERPROFILE")
                .or_else(|_| std::env::var("HOME"))
                .map(|h| PathBuf::from(h).join(".poseidon"))
        })
        .unwrap_or_else(|_| std::env::temp_dir());
    base.join("Poseidon").join("desktop_config.json")
}

fn default_scratch_workspace() -> PathBuf {
    let home = std::env::var("USERPROFILE")
        .or_else(|_| std::env::var("HOME"))
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::temp_dir());
    let scratch = home.join(".poseidon").join("scratch");
    let _ = fs::create_dir_all(&scratch);
    scratch
}

fn load_desktop_config() -> DesktopWorkspaceConfig {
    let path = desktop_config_path();
    let Ok(raw) = fs::read_to_string(&path) else {
        return DesktopWorkspaceConfig::default();
    };
    serde_json::from_str::<DesktopWorkspaceConfig>(&raw).unwrap_or_default()
}

fn persist_desktop_config(cfg: &DesktopWorkspaceConfig) -> Result<(), String> {
    let path = desktop_config_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create config directory: {e}"))?;
    }
    let body = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Failed to serialize desktop config: {e}"))?;
    fs::write(&path, body).map_err(|e| format!("Failed to write desktop config: {e}"))
}

fn resolve_initial_workspace(cfg: &DesktopWorkspaceConfig) -> (PathBuf, bool) {
    // 1. Explicit CLI folder argument (e.g. `Poseidon.exe C:\Projects\my-app`)
    if let Some(arg_path) = std::env::args().nth(1) {
        let p = PathBuf::from(arg_path);
        if p.is_dir() {
            return (p, false);
        }
    }
    // 2. Explicit POSEIDON_WORKSPACE override
    if let Ok(env_ws) = std::env::var("POSEIDON_WORKSPACE") {
        let p = PathBuf::from(env_ws);
        if p.is_dir() {
            return (p, false);
        }
    }
    // 3. Previously opened project persisted across launches
    if let Some(last) = &cfg.last_workspace {
        let p = PathBuf::from(last);
        if p.is_dir() {
            return (p, false);
        }
    }
    // 4. First launch: isolate into ~/.poseidon/scratch (never Poseidon's own source repo!)
    //    and prompt the user with the clean Open Folder launcher.
    (default_scratch_workspace(), true)
}

#[tauri::command]
fn save_last_workspace(path: String, state: State<'_, BackendState>) -> Result<Vec<String>, String> {
    let trimmed = path.trim().to_string();
    if trimmed.is_empty() {
        return Err("Workspace path cannot be empty.".to_string());
    }
    let mut cfg = load_desktop_config();
    cfg.last_workspace = Some(trimmed.clone());
    cfg.recent_workspaces
        .retain(|p| !p.eq_ignore_ascii_case(&trimmed));
    cfg.recent_workspaces.insert(0, trimmed.clone());
    cfg.recent_workspaces.truncate(10);
    persist_desktop_config(&cfg)?;

    if let Ok(mut ws_guard) = state.workspace.lock() {
        *ws_guard = PathBuf::from(&trimmed);
    }
    if let Ok(mut rec_guard) = state.recent_workspaces.lock() {
        *rec_guard = cfg.recent_workspaces.clone();
    }
    Ok(cfg.recent_workspaces)
}

#[tauri::command]
async fn pick_workspace_folder(app: AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    app.dialog()
        .file()
        .set_title("Choose Workspace Folder")
        .pick_folder(move |folder| {
            let resolved = folder.and_then(|f| {
                f.into_path()
                    .ok()
                    .map(|p| p.to_string_lossy().to_string())
            });
            let _ = tx.send(resolved);
        });
    rx.recv()
        .map_err(|e| format!("Folder dialog cancelled or failed: {e}"))
}

pub fn run() {
    let port = find_free_loopback_port().unwrap_or(2701);
    let desktop_cfg = load_desktop_config();
    let (initial_workspace, needs_workspace_picker) = resolve_initial_workspace(&desktop_cfg);
    let valid_recent: Vec<String> = desktop_cfg
        .recent_workspaces
        .into_iter()
        .filter(|p| Path::new(p).is_dir())
        .collect();

    let (child_opt, job_opt) = match spawn_backend(port, &initial_workspace) {
        Ok((child, job_raw)) => (Some(child), job_raw),
        Err(err) => {
            eprintln!("{err}");
            (None, None)
        }
    };

    let backend_state = BackendState {
        port,
        workspace: Mutex::new(initial_workspace),
        needs_workspace_picker,
        recent_workspaces: Mutex::new(valid_recent),
        child: Mutex::new(child_opt),
        #[cfg(windows)]
        _job: Mutex::new(job_opt.map(JobGuard)),
    };

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(backend_state)
        .invoke_handler(tauri::generate_handler![
            get_backend_info,
            ensure_backend_ready,
            pick_workspace_folder,
            save_last_workspace
        ])
        .build(tauri::generate_context!())
        .expect("failed to build Poseidon Desktop");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::ExitRequested { .. } | RunEvent::Exit) {
            let state = app_handle.state::<BackendState>();
            state.shutdown();
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allocates_free_loopback_port() {
        let p = find_free_loopback_port().expect("should allocate free port");
        assert!(p > 0);
    }

    #[test]
    fn discovers_poseidon_repo_root() {
        let root = discover_repo_root().expect("should locate Poseidon-CLI repo root");
        assert!(is_poseidon_repo(&root));
    }

    #[test]
    fn resolves_venv_python_when_present() {
        let root = discover_repo_root().expect("repo root");
        let py = resolve_python_executable(Some(&root));
        assert!(py.to_string_lossy().contains("python"));
    }

    #[test]
    fn first_launch_uses_scratch_workspace_and_not_own_repo() {
        let empty = DesktopWorkspaceConfig::default();
        let (ws, needs_picker) = resolve_initial_workspace(&empty);
        assert!(needs_picker);
        assert!(!is_poseidon_repo(&ws));
        assert!(ws.to_string_lossy().contains("scratch"));
    }
}
