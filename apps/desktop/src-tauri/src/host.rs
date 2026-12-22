use fs2::FileExt;
use reqwest::blocking::Client;
use reqwest::redirect::Policy;
use serde::{Deserialize, Serialize};
use std::fs::{self, DirBuilder, File, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

#[cfg(test)]
mod tests;

pub type HostResult<T> = Result<T, String>;

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct Settings {
    has_key: bool,
    port: u16,
    staff_url: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Backup {
    path: String,
    timestamp: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub status: &'static str,
    pub detail: String,
    pub running: bool,
    pub local_url: Option<String>,
    pub staff_url: Option<String>,
    pub last_backup: Option<Backup>,
    pub version: String,
    pub updates_enabled: bool,
}

pub struct Host {
    data: PathBuf,
    payload: PathBuf,
    version: semver::Version,
    updates_enabled: bool,
    lock: Option<File>,
    server: Option<Child>,
    local_url: Option<String>,
    setup_token: String,
    settings: Settings,
    error: Option<String>,
    install_failed: bool,
}

impl Host {
    pub fn new(
        data: PathBuf,
        payload: PathBuf,
        version: semver::Version,
        updates_enabled: bool,
    ) -> Self {
        Self {
            data,
            payload,
            version,
            updates_enabled,
            lock: None,
            server: None,
            local_url: None,
            setup_token: String::new(),
            settings: Settings::default(),
            error: None,
            install_failed: false,
        }
    }

    pub fn start(&mut self) -> HostResult<()> {
        if self.install_failed {
            return Err(
                "Quit the launcher and check the installed version before restarting the clinic."
                    .into(),
            );
        }
        if self.running() {
            return if self.local_url.is_some() {
                Ok(())
            } else {
                Err("Stop the clinic server before retrying startup.".into())
            };
        }
        let result = self.prepare().and_then(|()| self.spawn());
        self.error = result.as_ref().err().cloned();
        result
    }

    pub fn install_failed(&mut self) -> String {
        let message = "The installer returned an error. The clinic stayed stopped; check the installed version before reopening it.";
        self.install_failed = true;
        self.error = Some(message.into());
        message.into()
    }

    pub fn stop(&mut self) -> HostResult<()> {
        self.local_url = None;
        self.setup_token.clear();
        let Some(server) = self.server.as_mut() else {
            self.error = None;
            return Ok(());
        };
        drop(server.stdin.take());
        let deadline = Instant::now() + Duration::from_secs(30);
        loop {
            match server.try_wait() {
                Ok(Some(status)) => {
                    self.server = None;
                    self.error = None;
                    if !status.success() {
                        let message = "The clinic server exited with an error. Retry startup before attempting an update.";
                        self.error = Some(message.into());
                        return Err(message.into());
                    }
                    return Ok(());
                }
                Ok(None) if Instant::now() < deadline => thread::sleep(Duration::from_millis(100)),
                _ => {
                    let message =
                        "The clinic did not shut down cleanly. Retry Stop before updating.";
                    self.error = Some(message.into());
                    return Err(message.into());
                }
            }
        }
    }

    pub fn snapshot(&mut self) -> Snapshot {
        let running = self.running();
        let (status, detail) = match (&self.error, running, &self.local_url) {
            (Some(error), _, _) => ("needs attention", error.clone()),
            (_, true, Some(_)) => (
                "online",
                "The clinic server is running on this computer.".into(),
            ),
            _ => ("stopped", "Start the server to open the clinic.".into()),
        };
        Snapshot {
            status,
            detail,
            running,
            local_url: self.local_url.clone(),
            staff_url: self.staff_url().map(str::to_owned),
            last_backup: self.last_backup(),
            version: self.version.to_string(),
            updates_enabled: self.updates_enabled,
        }
    }

    pub fn staff_url(&self) -> Option<&str> {
        (!self.settings.staff_url.is_empty()).then_some(self.settings.staff_url.as_str())
    }

    pub fn browser_url(&mut self) -> HostResult<String> {
        if !self.running() {
            return Err("Start the clinic before opening it.".into());
        }
        let local = self
            .local_url
            .as_ref()
            .ok_or("Wait for the clinic to start.")?;
        let setup = format!("{local}/setup");
        let response = health_client()?
            .get(&setup)
            .send()
            .map_err(|_| "The local clinic did not respond. Restart the server and try again.")?;
        if response.status() == reqwest::StatusCode::OK {
            return Ok(format!("{setup}#{}", self.setup_token));
        }
        if response.status().is_redirection() {
            return Ok(format!("{}/login", self.staff_url().unwrap_or(local)));
        }
        Err("The clinic login could not be opened. Check the server status.".into())
    }

    pub fn test_staff_link(&mut self) -> HostResult<()> {
        if !self.running() {
            return Err("Start the clinic before testing the staff link.".into());
        }
        let url = self
            .staff_url()
            .ok_or("Configure the clinic's LAN HTTPS address first.")?;
        health(health_client()?, url)
            .then_some(())
            .ok_or_else(|| "The HTTPS health check failed. Check Caddy, DNS, and certificate trust from this computer.".into())
    }

    pub fn backup(&mut self, label: &str) -> HostResult<String> {
        self.acquire_lock()?;
        self.settings = self.read_settings()?;
        if !self.database().is_file() || !self.settings.has_key {
            return Err("No initialized clinic database is available to back up.".into());
        }
        let directory = self.backups();
        private_directory(&directory)
            .map_err(|_| "Could not create the private backup directory.")?;
        let filename = format!("{label}-{}.sqlite", timestamp()?.as_nanos());
        let destination = directory.join(filename);
        self.run(&["maintenance:backup"], Some(&destination))
            .map_err(|_| {
                "SQLite backup failed. Check disk space and permissions before updating."
                    .to_string()
            })?;
        Ok(destination.to_string_lossy().into_owned())
    }

    pub fn diagnostics(&mut self) -> HostResult<String> {
        self.acquire_lock()?;
        let snapshot = self.snapshot();
        let directory = self.data.join("storage/diagnostics");
        private_directory(&directory)
            .map_err(|_| "Could not create the private diagnostics directory.")?;
        let path = directory.join(format!("host-{}.json", timestamp()?.as_nanos()));
        let mut file =
            private_new_file(&path).map_err(|_| "Could not create the diagnostics file.")?;
        serde_json::to_writer_pretty(
            &mut file,
            &serde_json::json!({
                "version": snapshot.version,
                "platform": std::env::consts::OS,
                "status": snapshot.status,
                "detail": snapshot.detail,
                "staffHttpsConfigured": snapshot.staff_url.is_some(),
                "backupPresent": snapshot.last_backup.is_some(),
                "updatesEnabled": snapshot.updates_enabled,
            }),
        )
        .map_err(|_| "Could not write the diagnostics file.")?;
        Ok(path.to_string_lossy().into_owned())
    }

    fn prepare(&mut self) -> HostResult<()> {
        self.acquire_lock()?;
        private_directory(&self.data.join("storage"))
            .map_err(|_| "Could not prepare clinic storage.")?;
        let configuration = self.data.join(".env");
        if !configuration.exists() {
            if self.database().exists() {
                return Err("The existing database has no .env. Restore the original configuration before starting.".into());
            }
            let template = fs::read(self.payload.join("install.env"))
                .map_err(|_| "The bundled configuration is missing.")?;
            private_new_file(&configuration)
                .and_then(|mut file| file.write_all(&template))
                .map_err(|_| "Could not create the local clinic configuration.")?;
        }
        self.settings = self.read_settings()?;
        let marker = self.data.join("storage/tauri-version");
        let previous = match fs::read_to_string(&marker) {
            Ok(value) => Some(
                value
                    .trim()
                    .parse::<semver::Version>()
                    .map_err(|_| "The installed-version record could not be read safely.")?,
            ),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => None,
            Err(_) => return Err("Could not read the installed-version record.".into()),
        };
        if previous
            .as_ref()
            .is_some_and(|installed| installed > &self.version)
        {
            return Err("This launcher is older than the last clinic version. Install a newer launcher; do not open a migrated database with an older build.".into());
        }
        if !self.database().is_file() && previous.is_some() {
            return Err(
                "The clinic database is missing. Restore it before starting the server.".into(),
            );
        }
        if !self.settings.has_key {
            if self.database().exists() {
                return Err("The existing clinic is missing its app key. Restore the original .env before starting.".into());
            }
            self.run(&["key:generate"], None)
                .map_err(|_| "Could not initialize the clinic app key.")?;
            self.settings = self.read_settings()?;
        }
        if previous.as_ref() != Some(&self.version) && self.database().is_file() {
            self.backup("before-migration")?;
        }
        install_assets(&self.payload.join("public"), &self.data.join("public")).map_err(|_| {
            "Could not use the bundled web assets. Check the data directory and retry."
        })?;
        self.run(&["migrate", "--force"], None)
            .map_err(|_| "Database migration failed. The server was not started; retain the pre-migration backup before seeking help.")?;
        let staged_marker = marker.with_extension("pending");
        fs::write(&staged_marker, self.version.to_string())
            .and_then(|()| fs::rename(staged_marker, marker))
            .map_err(|_| "Migration finished, but the installed version could not be recorded.")?;
        Ok(())
    }

    fn acquire_lock(&mut self) -> HostResult<()> {
        if self.lock.is_none() {
            private_directory(&self.data)
                .map_err(|_| "Could not open the private clinic data directory.")?;
            let path = self.data.join("launch.lock");
            if fs::symlink_metadata(&path).is_ok_and(|meta| !meta.is_file()) {
                return Err("The clinic lock path is not a regular file.".into());
            }
            let mut options = OpenOptions::new();
            options.read(true).write(true).create(true).truncate(false);
            #[cfg(unix)]
            {
                use std::os::unix::fs::OpenOptionsExt;
                options.mode(0o600);
            }
            let file = options
                .open(path)
                .map_err(|_| "Could not open the clinic lock.")?;
            FileExt::try_lock_exclusive(&file).map_err(|_| {
                "Another Lara LAN launcher is using these records. Quit it and try again."
            })?;
            self.lock = Some(file);
        }
        Ok(())
    }

    fn running(&mut self) -> bool {
        if let Some(server) = self.server.as_mut() {
            match server.try_wait() {
                Ok(None) => return true,
                Err(_) => {
                    self.error = Some("The clinic server state could not be verified.".into());
                    return true;
                }
                Ok(Some(_)) => {}
            }
            self.server = None;
            self.local_url = None;
            self.setup_token.clear();
            self.error =
                Some("The clinic server stopped unexpectedly. Select Start to try again.".into());
        }
        false
    }

    fn spawn(&mut self) -> HostResult<()> {
        let client = health_client()?;
        let mut token = [0u8; 32];
        getrandom::fill(&mut token)
            .map_err(|_| "Could not securely initialize first-run setup.")?;
        self.setup_token = token.iter().map(|byte| format!("{byte:02x}")).collect();
        let mut server = self
            .command()
            .arg("desktop:serve")
            .env("LARA_LAN_SETUP_TOKEN", &self.setup_token)
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|_| "Could not launch the bundled clinic server.")?;
        let stderr = server.stderr.take().expect("server stderr is piped");
        let (sender, ready) = mpsc::sync_channel(1);
        let configured_port = self.settings.port;
        thread::spawn(move || {
            let mut sender = Some(sender);
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                if let Some(port) = ready_port(&line, configured_port) {
                    if let Some(sender) = sender.take() {
                        let _ = sender.send(port);
                    }
                }
            }
        });
        self.server = Some(server);
        if let Ok(port) = ready.recv_timeout(Duration::from_secs(15)) {
            let origin = format!("http://127.0.0.1:{port}");
            if self.running() && health(client, &origin) {
                self.local_url = Some(origin);
                return Ok(());
            }
        }
        let _ = self.stop();
        Err(format!("The clinic did not start on loopback port {}. Check for another service using that port and verify the clinic configuration.", self.settings.port))
    }

    fn command(&self) -> Command {
        let mut command = Command::new(self.payload.join(if cfg!(windows) {
            "clinic.exe"
        } else {
            "clinic"
        }));
        command.current_dir(&self.data).env_clear();
        for name in [
            "HOME",
            "PATH",
            "SYSTEMROOT",
            "WINDIR",
            "USERPROFILE",
            "TMPDIR",
            "TEMP",
            "TMP",
            "TZ",
        ] {
            if let Some(value) = std::env::var_os(name) {
                command.env(name, value);
            }
        }
        command
            .env("APP_ENV", "production")
            .env("APP_DEBUG", "false")
            .env("APP_BASE_PATH", &self.data)
            .env("OTEL_SDK_DISABLED", "true")
            .env("SESSION_COOKIE", "lara_lan_desktop_session");
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }
        command
    }

    fn read_settings(&self) -> HostResult<Settings> {
        let output = self
            .command()
            .arg("desktop:settings")
            .stdin(Stdio::null())
            .output()
            .map_err(|_| "Could not read the clinic configuration.")?;
        if !output.status.success() {
            return Err("The clinic configuration is invalid or points outside the managed SQLite database. No migration was run.".into());
        }
        serde_json::from_slice(&output.stdout)
            .map_err(|_| "Could not read the clinic configuration.".into())
    }

    fn run(&self, arguments: &[&str], output: Option<&Path>) -> HostResult<()> {
        let mut command = self.command();
        command
            .args(arguments)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        if let Some(output) = output {
            command.arg("--output").arg(output);
        }
        match command.status() {
            Ok(status) if status.success() => Ok(()),
            _ => Err("The clinic maintenance command failed.".into()),
        }
    }

    fn database(&self) -> PathBuf {
        self.data.join("storage/database.sqlite")
    }

    fn backups(&self) -> PathBuf {
        self.data.join("storage/backups")
    }

    fn last_backup(&self) -> Option<Backup> {
        fs::read_dir(self.backups())
            .ok()?
            .flatten()
            .filter_map(|entry| {
                if !entry.file_type().ok()?.is_file() || entry.path().extension()? != "sqlite" {
                    return None;
                }
                let timestamp = entry
                    .metadata()
                    .ok()?
                    .modified()
                    .ok()?
                    .duration_since(UNIX_EPOCH)
                    .ok()?
                    .as_secs();
                Some(Backup {
                    path: entry.path().to_string_lossy().into_owned(),
                    timestamp,
                })
            })
            .max_by_key(|backup| backup.timestamp)
    }
}

fn health_client() -> HostResult<Client> {
    Client::builder()
        .redirect(Policy::none())
        .timeout(Duration::from_secs(4))
        .no_proxy()
        .build()
        .map_err(|_| "Could not initialize the clinic health check.".into())
}

fn health(client: Client, origin: &str) -> bool {
    client
        .get(format!("{origin}/up"))
        .send()
        .is_ok_and(|response| response.status() == reqwest::StatusCode::OK)
}

fn ready_port(line: &str, configured: u16) -> Option<u16> {
    let (_, suffix) = line.split_once("Server running at `http://127.0.0.1:")?;
    let (number, _) = suffix.split_once('`')?;
    let port = number.parse::<u16>().ok()?;
    (port != 0 && (configured == 0 || configured == port)).then_some(port)
}

fn timestamp() -> HostResult<Duration> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| "The system clock is invalid.".into())
}

fn private_directory(path: &Path) -> std::io::Result<()> {
    let mut directory = DirBuilder::new();
    directory.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        directory.mode(0o700);
    }
    directory.create(path)
}

fn private_new_file(path: &Path) -> std::io::Result<File> {
    let mut file = OpenOptions::new();
    file.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        file.mode(0o600);
    }
    file.open(path)
}

#[cfg(unix)]
fn install_assets(source: &Path, target: &Path) -> std::io::Result<()> {
    if fs::read_link(target).is_ok_and(|path| path == source) {
        return Ok(());
    }
    match fs::symlink_metadata(target) {
        Ok(metadata) if metadata.is_symlink() => fs::remove_file(target)?,
        Ok(_) => {
            return Err(std::io::Error::new(
                std::io::ErrorKind::AlreadyExists,
                "not a managed public link",
            ))
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(error),
    }
    std::os::unix::fs::symlink(source, target)
}

#[cfg(windows)]
fn install_assets(source: &Path, target: &Path) -> std::io::Result<()> {
    private_directory(target)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let destination = target.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            install_assets(&entry.path(), &destination)?;
        } else {
            fs::copy(entry.path(), destination)?;
        }
    }
    Ok(())
}
