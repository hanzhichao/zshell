use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde::{Deserialize, Serialize};
use ssh2::Session;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::{mpsc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use uuid::Uuid;

mod crypto;

// ---------------------------------------------------------------------------
// App state
// ---------------------------------------------------------------------------

struct SessionHandle {
    tx: mpsc::SyncSender<SshCmd>,
}

pub struct AppState {
    sessions: Mutex<HashMap<String, SessionHandle>>,
    crypto_key: Vec<u8>,
}

// ---------------------------------------------------------------------------
// SSH session worker
// ---------------------------------------------------------------------------

enum SshCmd {
    Input(Vec<u8>),
    Resize { cols: u32, rows: u32 },
    Close,
}

#[derive(Deserialize, Clone)]
struct ConnectParams {
    host: String,
    port: u16,
    username: String,
    auth_type: String,
    password_enc: Option<String>,
    private_key_enc: Option<String>,
    passphrase_enc: Option<String>,
}

fn run_ssh_session(
    params: ConnectParams,
    key: Vec<u8>,
    cmd_rx: mpsc::Receiver<SshCmd>,
    session_id: String,
    app: AppHandle,
    result_tx: mpsc::SyncSender<Result<(), String>>,
) {
    let addr = format!("{}:{}", params.host, params.port);
    let tcp = match TcpStream::connect(&addr) {
        Ok(t) => t,
        Err(e) => {
            let _ = result_tx.send(Err(format!("Connection failed: {e}")));
            return;
        }
    };

    let mut session = match Session::new() {
        Ok(s) => s,
        Err(e) => {
            let _ = result_tx.send(Err(format!("SSH init: {e}")));
            return;
        }
    };
    session.set_tcp_stream(tcp);
    if let Err(e) = session.handshake() {
        let _ = result_tx.send(Err(format!("Handshake: {e}")));
        return;
    }

    // Auth
    let auth_err = match params.auth_type.as_str() {
        "password" => {
            let enc = match params.password_enc {
                Some(ref e) => e.clone(),
                None => {
                    let _ = result_tx.send(Err("Password required".into()));
                    return;
                }
            };
            let pwd = match crypto::decrypt(&enc, &key) {
                Ok(p) => p,
                Err(e) => {
                    let _ = result_tx.send(Err(format!("Decrypt password: {e}")));
                    return;
                }
            };
            session.userauth_password(&params.username, &pwd).err()
        }
        "key" | "key_password" => {
            let enc = match params.private_key_enc {
                Some(ref e) => e.clone(),
                None => {
                    let _ = result_tx.send(Err("Private key required".into()));
                    return;
                }
            };
            let key_content = match crypto::decrypt(&enc, &key) {
                Ok(k) => k,
                Err(e) => {
                    let _ = result_tx.send(Err(format!("Decrypt key: {e}")));
                    return;
                }
            };
            let tmp = std::env::temp_dir().join(format!("zshell_key_{}", &session_id[..8]));
            if let Err(e) = std::fs::write(&tmp, &key_content) {
                let _ = result_tx.send(Err(format!("Write tmp key: {e}")));
                return;
            }
            let passphrase = params
                .passphrase_enc
                .and_then(|e| crypto::decrypt(&e, &key).ok());
            let res = session
                .userauth_pubkey_file(&params.username, None, &tmp, passphrase.as_deref())
                .err();
            let _ = std::fs::remove_file(&tmp);
            res
        }
        _ => {
            let _ = result_tx.send(Err("Unknown auth type".into()));
            return;
        }
    };

    if let Some(e) = auth_err {
        let _ = result_tx.send(Err(format!("Authentication failed: {e}")));
        return;
    }

    let mut channel = match session
        .channel_session()
        .and_then(|mut ch| {
            ch.request_pty("xterm-256color", None, Some((220, 50, 0, 0)))?;
            ch.shell()?;
            Ok(ch)
        }) {
        Ok(ch) => ch,
        Err(e) => {
            let _ = result_tx.send(Err(format!("Open channel: {e}")));
            return;
        }
    };

    session.set_blocking(false);
    let _ = result_tx.send(Ok(()));

    let mut buf = vec![0u8; 8192];
    'main: loop {
        // Drain stdout
        let mut did_read = false;
        loop {
            match channel.read(&mut buf) {
                Ok(0) => break 'main,
                Ok(n) => {
                    did_read = true;
                    let _ = app.emit(
                        &format!("ssh:output:{session_id}"),
                        B64.encode(&buf[..n]),
                    );
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => break,
                Err(_) => break 'main,
            }
        }

        // Drain commands
        loop {
            match cmd_rx.try_recv() {
                Ok(SshCmd::Input(data)) => {
                    if channel.write_all(&data).is_err() {
                        break 'main;
                    }
                    let _ = channel.flush();
                }
                Ok(SshCmd::Resize { cols, rows }) => {
                    let _ = channel.request_pty_size(cols, rows, None, None);
                }
                Ok(SshCmd::Close) | Err(mpsc::TryRecvError::Disconnected) => break 'main,
                Err(mpsc::TryRecvError::Empty) => break,
            }
        }

        if channel.eof() {
            break;
        }

        if !did_read {
            thread::sleep(Duration::from_millis(8));
        }
    }

    let _ = channel.close();
    let _ = app.emit(&format!("ssh:closed:{session_id}"), "");
}

// ---------------------------------------------------------------------------
// SSH commands
// ---------------------------------------------------------------------------

#[tauri::command]
fn ssh_connect(
    params: ConnectParams,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let session_id = Uuid::new_v4().to_string();
    let (cmd_tx, cmd_rx) = mpsc::sync_channel::<SshCmd>(256);
    let (res_tx, res_rx) = mpsc::sync_channel::<Result<(), String>>(1);

    let key = state.crypto_key.clone();
    let sid = session_id.clone();
    let app2 = app.clone();

    thread::spawn(move || {
        run_ssh_session(params, key, cmd_rx, sid, app2, res_tx);
    });

    match res_rx.recv_timeout(Duration::from_secs(30)) {
        Ok(Ok(())) => {}
        Ok(Err(e)) => return Err(e),
        Err(_) => return Err("Connection timed out".into()),
    }

    state
        .sessions
        .lock()
        .unwrap()
        .insert(session_id.clone(), SessionHandle { tx: cmd_tx });

    Ok(session_id)
}

#[tauri::command]
fn ssh_send_input(
    session_id: String,
    data: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let bytes = B64.decode(&data).map_err(|e| e.to_string())?;
    let sessions = state.sessions.lock().unwrap();
    let handle = sessions.get(&session_id).ok_or("Session not found")?;
    handle.tx.send(SshCmd::Input(bytes)).map_err(|_| "Session closed".into())
}

#[tauri::command]
fn ssh_resize(
    session_id: String,
    cols: u32,
    rows: u32,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let sessions = state.sessions.lock().unwrap();
    if let Some(h) = sessions.get(&session_id) {
        let _ = h.tx.try_send(SshCmd::Resize { cols, rows });
    }
    Ok(())
}

#[tauri::command]
fn ssh_disconnect(session_id: String, state: State<'_, AppState>) -> Result<(), String> {
    let mut sessions = state.sessions.lock().unwrap();
    if let Some(h) = sessions.remove(&session_id) {
        let _ = h.tx.try_send(SshCmd::Close);
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Crypto commands (for frontend to encrypt before storing in SQLite)
// ---------------------------------------------------------------------------

#[tauri::command]
fn encrypt_data(data: String, state: State<'_, AppState>) -> Result<String, String> {
    crypto::encrypt(&data, &state.crypto_key)
}

#[tauri::command]
fn decrypt_data(data: String, state: State<'_, AppState>) -> Result<String, String> {
    crypto::decrypt(&data, &state.crypto_key)
}

// ---------------------------------------------------------------------------
// SFTP commands
// ---------------------------------------------------------------------------

#[derive(Serialize)]
struct SftpEntry {
    name: String,
    path: String,
    is_dir: bool,
    size: u64,
    modified: i64,
    permissions: u32,
}

fn make_sftp_session(params: &ConnectParams, key: &[u8]) -> Result<Session, String> {
    let addr = format!("{}:{}", params.host, params.port);
    let tcp = TcpStream::connect(&addr).map_err(|e| format!("Connect: {e}"))?;
    let mut session = Session::new().map_err(|e| e.to_string())?;
    session.set_tcp_stream(tcp);
    session.handshake().map_err(|e| format!("Handshake: {e}"))?;

    match params.auth_type.as_str() {
        "password" => {
            let enc = params.password_enc.as_ref().ok_or("Password required")?;
            let pwd = crypto::decrypt(enc, key)?;
            session
                .userauth_password(&params.username, &pwd)
                .map_err(|e| format!("Auth: {e}"))?;
        }
        "key" | "key_password" => {
            let enc = params.private_key_enc.as_ref().ok_or("Key required")?;
            let key_content = crypto::decrypt(enc, key)?;
            let tmp = std::env::temp_dir().join("zshell_sftp_key_tmp");
            std::fs::write(&tmp, &key_content).map_err(|e| e.to_string())?;
            let passphrase = params
                .passphrase_enc
                .as_ref()
                .and_then(|e| crypto::decrypt(e, key).ok());
            let res = session
                .userauth_pubkey_file(&params.username, None, &tmp, passphrase.as_deref());
            let _ = std::fs::remove_file(&tmp);
            res.map_err(|e| format!("Key auth: {e}"))?;
        }
        _ => return Err("Unknown auth type".into()),
    }
    Ok(session)
}

#[tauri::command]
fn sftp_list_dir(
    params: ConnectParams,
    path: String,
    state: State<'_, AppState>,
) -> Result<Vec<SftpEntry>, String> {
    let session = make_sftp_session(&params, &state.crypto_key)?;
    let sftp = session.sftp().map_err(|e| e.to_string())?;
    let entries = sftp
        .readdir(std::path::Path::new(&path))
        .map_err(|e| format!("readdir: {e}"))?;

    let mut result: Vec<SftpEntry> = entries
        .into_iter()
        .map(|(p, stat)| SftpEntry {
            name: p
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("")
                .to_string(),
            path: p.to_string_lossy().into_owned(),
            is_dir: stat.is_dir(),
            size: stat.size.unwrap_or(0),
            modified: stat.mtime.unwrap_or(0) as i64,
            permissions: stat.perm.unwrap_or(0),
        })
        .collect();

    result.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then(a.name.cmp(&b.name)));
    Ok(result)
}

#[tauri::command]
fn sftp_download(
    params: ConnectParams,
    remote_path: String,
    local_path: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let session = make_sftp_session(&params, &state.crypto_key)?;
    let sftp = session.sftp().map_err(|e| e.to_string())?;
    let mut file = sftp
        .open(std::path::Path::new(&remote_path))
        .map_err(|e| format!("open: {e}"))?;
    let mut buf = Vec::new();
    file.read_to_end(&mut buf).map_err(|e| e.to_string())?;
    std::fs::write(&local_path, &buf).map_err(|e| e.to_string())
}

#[tauri::command]
fn sftp_upload(
    params: ConnectParams,
    local_path: String,
    remote_path: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let session = make_sftp_session(&params, &state.crypto_key)?;
    let sftp = session.sftp().map_err(|e| e.to_string())?;
    let data = std::fs::read(&local_path).map_err(|e| e.to_string())?;
    let mut file = sftp
        .create(std::path::Path::new(&remote_path))
        .map_err(|e| format!("create: {e}"))?;
    file.write_all(&data).map_err(|e| e.to_string())
}

#[tauri::command]
fn sftp_mkdir(
    params: ConnectParams,
    remote_path: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let session = make_sftp_session(&params, &state.crypto_key)?;
    let sftp = session.sftp().map_err(|e| e.to_string())?;
    sftp.mkdir(std::path::Path::new(&remote_path), 0o755)
        .map_err(|e| format!("mkdir: {e}"))
}

#[tauri::command]
fn sftp_delete(
    params: ConnectParams,
    remote_path: String,
    is_dir: bool,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let session = make_sftp_session(&params, &state.crypto_key)?;
    let sftp = session.sftp().map_err(|e| e.to_string())?;
    if is_dir {
        sftp.rmdir(std::path::Path::new(&remote_path))
            .map_err(|e| format!("rmdir: {e}"))
    } else {
        sftp.unlink(std::path::Path::new(&remote_path))
            .map_err(|e| format!("unlink: {e}"))
    }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("app_data_dir: {e}"))?;
            let key = crypto::load_or_create_key(&data_dir)
                .map_err(|e| format!("crypto key: {e}"))?;
            app.manage(AppState {
                sessions: Mutex::new(HashMap::new()),
                crypto_key: key,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            encrypt_data,
            decrypt_data,
            ssh_connect,
            ssh_send_input,
            ssh_resize,
            ssh_disconnect,
            sftp_list_dir,
            sftp_download,
            sftp_upload,
            sftp_mkdir,
            sftp_delete,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
