import AppKit

@MainActor
final class Launcher: NSObject, NSApplicationDelegate {
    private let panel = "https://orbita-estudio.vercel.app/"
    private let chromeIdentifier = "com.google.Chrome"

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let chrome = NSWorkspace.shared.urlForApplication(withBundleIdentifier: chromeIdentifier),
              let bundle = Bundle(url: chrome),
              let executable = bundle.executableURL else {
            finishWithError("O Órbita Desktop precisa do Google Chrome instalado neste Mac.")
            return
        }
        let browser = Process()
        browser.executableURL = executable
        browser.arguments = ["--app=" + panel]
        browser.standardOutput = FileHandle.nullDevice
        browser.standardError = FileHandle.nullDevice
        browser.terminationHandler = { process in
            let status = process.terminationStatus
            Task { @MainActor in
                if status == 0 {
                    NSApp.terminate(nil)
                } else {
                    self.finishWithError("O Chrome não conseguiu abrir a janela do Órbita.")
                }
            }
        }
        do {
            try browser.run()
        } catch {
            finishWithError("O macOS não conseguiu iniciar o Google Chrome.")
        }
        // Chrome can stay in this process when it was closed at launch.
        // Leave the browser window running after the launcher exits.
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) {
            NSApp.terminate(nil)
        }
    }

    private func finishWithError(_ message: String) {
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = "Não foi possível abrir o Órbita Desktop"
        alert.informativeText = message
        alert.addButton(withTitle: "Abrir painel web")
        alert.addButton(withTitle: "Fechar")
        if alert.runModal() == .alertFirstButtonReturn, let url = URL(string: panel) {
            NSWorkspace.shared.open(url)
        }
        NSApp.terminate(nil)
    }
}

@main
struct DesktopMain {
    @MainActor static func main() {
        let app = NSApplication.shared
        let launcher = Launcher()
        app.delegate = launcher
        app.setActivationPolicy(.accessory)
        withExtendedLifetime(launcher) { app.run() }
    }
}
