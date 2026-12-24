use super::*;
use reqwest::{blocking::Response, header, StatusCode};

const EMAIL: &str = "synthetic-admin@example.test";
const PASSWORD: &str = "synthetic-clinic-password";

fn test_post(client: &Client, url: &str, fields: serde_json::Value) -> Response {
    let response = client.get(url).send().unwrap();
    let cookies = response
        .headers()
        .get_all(header::SET_COOKIE)
        .iter()
        .map(|value| value.to_str().unwrap().split(';').next().unwrap())
        .collect::<Vec<_>>();
    let csrf = cookies
        .iter()
        .find_map(|cookie| cookie.strip_prefix("XSRF-TOKEN="))
        .unwrap();
    client
        .post(url)
        .header(header::COOKIE, cookies.join("; "))
        .header(header::ACCEPT, "application/json")
        .header("X-XSRF-TOKEN", url_decode(csrf))
        .json(&fields)
        .send()
        .unwrap()
}

fn url_decode(value: &str) -> String {
    value
        .replace("%3D", "=")
        .replace("%2B", "+")
        .replace("%2F", "/")
}

#[test]
fn readiness_requires_the_owned_loopback_listener() {
    assert_eq!(
        ready_port(
            "Server running at `http://127.0.0.1:4123`. Press Ctrl+C to stop.",
            4123
        ),
        Some(4123)
    );
    assert_eq!(
        ready_port("Server running at `http://127.0.0.1:4123`.", 8000),
        None
    );
    assert_eq!(
        ready_port("Server running at `http://0.0.0.0:4123`.", 0),
        None
    );
}

#[test]
fn launcher_upgrade_keeps_the_clinic_and_requires_a_backup() {
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR"));
    let workspace = manifest.ancestors().nth(3).unwrap();
    let artifacts = workspace.join(".agents/artifacts");
    fs::create_dir_all(&artifacts).unwrap();
    let directory = tempfile::Builder::new()
        .prefix("desktop-upgrade-")
        .tempdir_in(artifacts)
        .unwrap();
    let payload = manifest.join("generated/payload");
    let data = directory.path().join("clinic");
    private_directory(&data).unwrap();
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let configuration = fs::read_to_string(payload.join("install.env"))
        .unwrap()
        .replace("SERVER_PORT=8000", &format!("SERVER_PORT={port}"));
    fs::write(data.join(".env"), configuration).unwrap();
    drop(listener);
    let client = health_client().unwrap();
    let mut original = Host::new(
        data.clone(),
        payload.clone(),
        "0.1.0".parse().unwrap(),
        false,
    );
    original.start().unwrap();
    let setup = original.browser_url().unwrap();
    let (setup_url, token) = setup.split_once('#').unwrap();
    let response = test_post(
        &client,
        setup_url,
        serde_json::json!({
            "clinicName": "Synthetic Upgrade Clinic", "timezone": "Africa/Harare", "name": "First Admin", "email": EMAIL,
            "password": PASSWORD, "passwordConfirmation": PASSWORD, "setupToken": token,
        }),
    );
    assert!(
        response.status().is_redirection(),
        "setup status: {}",
        response.status()
    );
    let mut replacement = Host::new(
        data.clone(),
        payload.clone(),
        "0.2.0".parse().unwrap(),
        false,
    );
    assert!(replacement
        .start()
        .unwrap_err()
        .contains("Another Easy HMS Musha launcher"));
    original.stop().unwrap();
    assert!(!health(client.clone(), &setup_url.replace("/setup", "")));
    drop(original);
    let original_env = fs::read(data.join(".env")).unwrap();
    let blocked_destination = data.join("storage/backups");
    fs::write(&blocked_destination, "not a directory").unwrap();
    assert!(replacement
        .start()
        .unwrap_err()
        .contains("backup directory"));
    assert!(!replacement.snapshot().running);
    assert_eq!(
        fs::read_to_string(data.join("storage/tauri-version")).unwrap(),
        "0.1.0"
    );
    fs::remove_file(blocked_destination).unwrap();
    replacement.start().unwrap();
    let snapshot = replacement.snapshot();
    assert!(snapshot.running);
    assert_eq!(snapshot.version, "0.2.0");
    assert!(snapshot
        .last_backup
        .unwrap()
        .path
        .contains("before-migration"));
    assert_eq!(fs::read(data.join(".env")).unwrap(), original_env);
    let login_url = replacement.browser_url().unwrap();
    assert!(login_url.ends_with("/login"));
    let response = test_post(
        &client,
        &login_url,
        serde_json::json!({"email": EMAIL, "password": PASSWORD}),
    );
    assert_eq!(response.status(), StatusCode::FOUND);
    assert!(response.headers()[header::LOCATION]
        .to_str()
        .unwrap()
        .ends_with("/visits"));
    let exported = fs::read_to_string(replacement.diagnostics().unwrap()).unwrap();
    assert!(
        !exported.contains(EMAIL)
            && !exported.contains("http://")
            && !exported.contains("Synthetic Upgrade Clinic")
    );
    replacement.stop().unwrap();
    drop(replacement);
    let mut older = Host::new(data, payload, "0.1.0".parse().unwrap(), false);
    assert!(older
        .start()
        .unwrap_err()
        .contains("older than the last clinic version"));
}
