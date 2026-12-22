import AppKit
import Darwin
import Foundation
import Security
#if canImport(Sparkle)
import Sparkle
#endif

struct LaunchError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

final class ClinicLauncher: NSObject, NSApplicationDelegate, NSMenuItemValidation {
    private let files = FileManager.default
    private let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 460, height: 260), styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
    private let status = NSTextField(wrappingLabelWithString: "Preparing your clinic…")
    private let openButton = NSButton(title: "Open clinic", target: nil, action: nil)
    private let opensBrowserOnLaunch = !ProcessInfo.processInfo.arguments.contains("--no-browser")
    private var server: Process?
    private var endpoint: URL?
    private var setupToken = ""
    private var startupOutput = ""
    private var startupTimeout: DispatchWorkItem?
    private var lockDescriptor: Int32 = -1
    private var waitingToQuit = false
    #if canImport(Sparkle)
    private var updates: SPUStandardUpdaterController?
    #endif

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        let appMenu = NSMenu()
        let applicationMenu = NSMenuItem()
        NSApp.mainMenu = appMenu
        appMenu.addItem(applicationMenu)
        applicationMenu.submenu = NSMenu()
        let updateItem = NSMenuItem(title: "Check for Updates…", action: #selector(checkForUpdates(_:)), keyEquivalent: "")
        updateItem.target = self
        applicationMenu.submenu?.addItem(updateItem)
        applicationMenu.submenu?.addItem(.separator())
        applicationMenu.submenu?.addItem(withTitle: "Quit Lara LAN", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        #if canImport(Sparkle)
        if Bundle.main.object(forInfoDictionaryKey: "SUFeedURL") is String {
            updates = SPUStandardUpdaterController(startingUpdater: true, updaterDelegate: nil, userDriverDelegate: nil)
        }
        #endif

        let title = NSTextField(labelWithString: "Lara LAN")
        title.font = .systemFont(ofSize: 30, weight: .semibold)
        let context = NSTextField(wrappingLabelWithString: "Your clinic runs on this Mac. Keep Lara LAN open while your team uses it.")
        context.textColor = .secondaryLabelColor
        openButton.target = self
        openButton.action = #selector(openClinic)
        openButton.bezelStyle = .rounded
        openButton.keyEquivalent = "\r"
        openButton.isEnabled = false
        let stack = NSStackView(views: [title, status, context, openButton])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 14
        stack.translatesAutoresizingMaskIntoConstraints = false
        let content = NSView()
        content.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 28),
            stack.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -28),
            stack.centerYAnchor.constraint(equalTo: content.centerYAnchor),
        ])
        window.title = "Lara LAN"
        window.contentView = content
        window.isReleasedWhenClosed = false
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let installation = try self.prepareInstallation()
                DispatchQueue.main.async {
                    do { try self.startServer(installation) }
                    catch { self.showFailure(error.localizedDescription) }
                }
            } catch {
                DispatchQueue.main.async { self.showFailure(error.localizedDescription) }
            }
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        window.makeKeyAndOrderFront(nil)
        return true
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard let server, server.isRunning else { return .terminateNow }
        waitingToQuit = true
        server.terminate()
        DispatchQueue.main.asyncAfter(deadline: .now() + 25) {
            if server.isRunning { kill(server.processIdentifier, SIGKILL) }
        }
        return .terminateLater
    }

    private struct Installation {
        let directory: URL
        let executable: URL
        let environment: [String: String]
    }

    private func prepareInstallation() throws -> Installation {
        guard let resources = Bundle.main.resourceURL,
              let support = files.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else {
            throw LaunchError(message: "Lara LAN could not find its application files. Reinstall the app and try again.")
        }
        let directory = support.appendingPathComponent("Lara LAN Desktop", isDirectory: true)
        try files.createDirectory(at: directory, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        lockDescriptor = Darwin.open(directory.appendingPathComponent("launch.lock").path, O_CREAT | O_RDWR | O_NOFOLLOW | O_CLOEXEC, 0o600)
        guard lockDescriptor >= 0, flock(lockDescriptor, LOCK_EX | LOCK_NB) == 0 else {
            throw LaunchError(message: "Lara LAN is already starting or running for this Mac account.")
        }
        let assetPath = directory.appendingPathComponent("public")
        let assets = resources.appendingPathComponent("public", isDirectory: true)
        if let destination = try? files.destinationOfSymbolicLink(atPath: assetPath.path) {
            if destination != assets.path {
                try files.removeItem(at: assetPath)
                try files.createSymbolicLink(at: assetPath, withDestinationURL: assets)
            }
        } else if !files.fileExists(atPath: assetPath.path) {
            try files.createSymbolicLink(at: assetPath, withDestinationURL: assets)
        } else {
            throw LaunchError(message: "An unexpected public folder was found in the clinic data directory. It was left untouched.")
        }
        try files.createDirectory(at: directory.appendingPathComponent("storage"), withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let configuration = directory.appendingPathComponent(".env")
        if !files.fileExists(atPath: configuration.path) {
            try files.copyItem(at: resources.appendingPathComponent("install.env"), to: configuration)
        }
        try files.setAttributes([.posixPermissions: 0o600], ofItemAtPath: configuration.path)
        let installation = Installation(directory: directory, executable: resources.appendingPathComponent("clinic"), environment: [
            "HOME": files.homeDirectoryForCurrentUser.path,
            "PATH": "/usr/bin:/bin",
            "APP_ENV": "production",
            "APP_DEBUG": "false",
            "APP_URL": "http://127.0.0.1",
            "OTEL_SDK_DISABLED": "true",
            "SESSION_COOKIE": "lara_lan_desktop_session",
            "LARA_LAN_TRUST_LOOPBACK_PROXY": "false",
        ])
        let text = try String(contentsOf: configuration, encoding: .utf8)
        let hasKey = text.split(separator: "\n").contains { line in
            line.hasPrefix("APP_KEY=") && !line.dropFirst(8).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }
        if !hasKey { try run(["key:generate"], installation) }
        let storage = directory.appendingPathComponent("storage", isDirectory: true)
        let installedBuild = storage.appendingPathComponent("desktop-build")
        if let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String {
            let previous = try? String(contentsOf: installedBuild, encoding: .utf8)
            if previous != build && files.fileExists(atPath: storage.appendingPathComponent("database.sqlite").path) {
                let backupFilename = "before-desktop-build-\(build).sqlite"
                let backup = storage.appendingPathComponent("backups", isDirectory: true)
                try files.createDirectory(at: backup, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
                let destination = backup.appendingPathComponent(backupFilename)
                if !files.fileExists(atPath: destination.path) {
                    do { try run(["maintenance:backup", "--output", destination.path], installation) }
                    catch { throw LaunchError(message: "Lara LAN could not back up the database. The update migrations were not run. Check free disk space and reopen Lara LAN.") }
                }
            }
            try run(["migrate", "--force"], installation)
            try build.write(to: installedBuild, atomically: true, encoding: .utf8)
            return installation
        }
        try run(["migrate", "--force"], installation)
        return installation
    }

    private func process(_ arguments: [String], _ installation: Installation) -> Process {
        let process = Process()
        process.executableURL = installation.executable
        process.currentDirectoryURL = installation.directory
        process.arguments = arguments
        process.environment = installation.environment
        process.standardInput = FileHandle.nullDevice
        return process
    }

    private func run(_ arguments: [String], _ installation: Installation) throws {
        let command = process(arguments, installation)
        command.standardOutput = FileHandle.nullDevice
        command.standardError = FileHandle.nullDevice
        try command.run()
        command.waitUntilExit()
        if command.terminationStatus != 0 {
            throw LaunchError(message: "Lara LAN could not prepare its local database. Your existing files were not replaced.")
        }
    }

    private func startServer(_ installation: Installation) throws {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard bytes.withUnsafeMutableBytes({ SecRandomCopyBytes(kSecRandomDefault, $0.count, $0.baseAddress!) }) == errSecSuccess else {
            throw LaunchError(message: "Lara LAN could not securely start. Quit the app and reopen it.")
        }
        setupToken = bytes.map { String(format: "%02x", $0) }.joined()
        let command = process(["serve", "--host=127.0.0.1", "--port=0"], installation)
        command.environment?["LARA_LAN_SETUP_TOKEN"] = setupToken
        let stream = Pipe()
        command.standardOutput = stream
        command.standardError = stream
        stream.fileHandleForReading.readabilityHandler = { handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            let output = String(decoding: data, as: UTF8.self)
            DispatchQueue.main.async { self.checkReady(output) }
        }
        command.terminationHandler = { _ in
            DispatchQueue.main.async {
                self.startupTimeout?.cancel()
                if self.waitingToQuit { NSApp.reply(toApplicationShouldTerminate: true); return }
                self.showFailure("The clinic server stopped. Quit Lara LAN and reopen it to try again.")
            }
        }
        try command.run()
        server = command
        let timeout = DispatchWorkItem {
            guard self.endpoint == nil, command.isRunning else { return }
            command.terminate()
        }
        startupTimeout = timeout
        DispatchQueue.main.asyncAfter(deadline: .now() + 15, execute: timeout)
    }

    private func checkReady(_ output: String) {
        guard endpoint == nil, server?.isRunning == true else { return }
        startupOutput = String((startupOutput + output).suffix(2048))
        guard let address = startupOutput.range(of: #"http://127\.0\.0\.1:\d+(?=`)"#, options: .regularExpression),
              let origin = URL(string: String(startupOutput[address])) else { return }
        endpoint = origin
        startupTimeout?.cancel()
        status.stringValue = "Your clinic is running on this Mac."
        openButton.isEnabled = true
        if opensBrowserOnLaunch { openClinic() }
    }

    @objc private func openClinic() {
        guard let endpoint, server?.isRunning == true else { return }
        openButton.isEnabled = false
        let setup = endpoint.appendingPathComponent("setup")
        URLSession.shared.dataTask(with: setup) { _, response, error in
            DispatchQueue.main.async {
                guard self.server?.isRunning == true else { return }
                self.openButton.isEnabled = true
                if error != nil {
                    self.status.stringValue = "The clinic could not be opened. Select Open clinic to retry."
                    return
                }
                let needsSetup = (response as? HTTPURLResponse)?.statusCode == 200 && response?.url?.path == "/setup"
                let page = needsSetup ? URL(string: "\(setup.absoluteString)#\(self.setupToken)")! : endpoint.appendingPathComponent("login")
                if !NSWorkspace.shared.open(page) {
                    self.status.stringValue = "The browser could not be opened. Check your default browser and try again."
                }
            }
        }.resume()
    }

    @objc private func checkForUpdates(_ sender: Any?) {
        #if canImport(Sparkle)
        if let updates {
            updates.checkForUpdates(sender)
            return
        }
        #endif
        let notice = NSAlert()
        notice.messageText = "Updates aren’t configured"
        notice.informativeText = "This build has no signed update channel. Install a newer Lara LAN package to update without deleting your clinic data."
        notice.addButton(withTitle: "OK")
        notice.runModal()
    }

    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        #if canImport(Sparkle)
        if item.action == #selector(checkForUpdates(_:)), let updates {
            return endpoint != nil && updates.updater.canCheckForUpdates
        }
        #endif
        return true
    }

    private func showFailure(_ message: String) {
        endpoint = nil
        openButton.isEnabled = false
        status.stringValue = message
    }
}

umask(0o077)
let application = NSApplication.shared
let launcher = ClinicLauncher()
application.delegate = launcher
application.run()
