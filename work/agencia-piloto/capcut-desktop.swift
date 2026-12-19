// Comando fechado para o adaptador local do Órbita. Não lê rascunhos do CapCut.
// Compilar com swiftc capcut-desktop.swift -o capcut-desktop.
import AppKit
import ApplicationServices
import ScreenCaptureKit
import Vision

let appID = "com.lemon.lvoverseas"
let validatedVersion = "10.0.0"
let workspace = NSWorkspace.shared
let installedURL = workspace.urlForApplication(withBundleIdentifier: appID)
let installedBundle = installedURL.flatMap { Bundle(url: $0) }
let installed = installedBundle?.bundleIdentifier == appID
let version = (installedBundle?.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? ""
let running = NSRunningApplication.runningApplications(withBundleIdentifier: appID)
let accessible = AXIsProcessTrusted()
let capture = CGPreflightScreenCaptureAccess()

func emit(_ body: [String: Any]) {
    guard let json = try? JSONSerialization.data(withJSONObject: body, options: [.sortedKeys]) else { return }
    print(String(decoding: json, as: UTF8.self))
}
struct Stopped: Error {
    let message: String
    init(_ value: String) { message = value }
}
let changed = Stopped("A janela ou o aplicativo mudou. Confira o projeto no CapCut antes de continuar.")
let projectFailure = Stopped("Não confirmei o nome exato do projeto reservado. Abra somente esse projeto no CapCut.")
let unsupported = Stopped("O controle assistido requer o CapCut Desktop 10.0.0 com Acessibilidade autorizada.")

func value(_ e: AXUIElement, _ name: String) -> CFTypeRef? {
    var v: CFTypeRef?
    guard AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success else { return nil }
    return v
}
func element(_ e: AXUIElement, _ name: String) -> AXUIElement? {
    guard let v = value(e,name), CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }
    return (v as! AXUIElement)
}
func text(_ e: AXUIElement, _ name: String) -> String {
    return (value(e, name) as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
}
func role(_ e: AXUIElement) -> String { text(e, kAXRoleAttribute) }
func title(_ e: AXUIElement) -> String { text(e, kAXTitleAttribute) }
func children(_ e: AXUIElement) -> [AXUIElement] { value(e,kAXChildrenAttribute) as? [AXUIElement] ?? [] }
func belongs(_ e: AXUIElement, to pid: pid_t) -> Bool {
    var found: pid_t = 0
    return AXUIElementGetPid(e,&found) == .success && found == pid
}
func frame(_ e: AXUIElement) -> CGRect? {
    guard let pt = value(e,kAXPositionAttribute), let sz = value(e,kAXSizeAttribute),
          CFGetTypeID(pt) == AXValueGetTypeID(), CFGetTypeID(sz) == AXValueGetTypeID() else { return nil }
    var pos = CGPoint.zero, size = CGSize.zero
    guard AXValueGetValue(pt as! AXValue,.cgPoint,&pos), AXValueGetValue(sz as! AXValue,.cgSize,&size) else { return nil }
    return CGRect(origin: pos, size:size)
}
func unlocked() -> Bool {
    guard let state = CGSessionCopyCurrentDictionary() as? [String: Any] else { return false }
    return state["kCGSSessionOnConsoleKey"] as? Bool == true &&
        (state["kCGSessionLoginDoneKey"] ?? state["kCGSSessionLoginDoneKey"]) as? Bool == true &&
        state["CGSSessionScreenIsLocked"] as? Bool != true &&
        (state["kCGSSessionUserIDKey"] as? NSNumber)?.uint32Value == getuid()
}

import CryptoKit
let fm = FileManager.default
let base = fm.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Orbita/CAPCUT").path
let invalid = Stopped("Esta montagem requer as faixas locais verificadas do projeto aprovado.")
func matches(_ s: String,_ pattern: String) -> Bool { s.range(of:pattern,options:.regularExpression) != nil }
struct Asset {
    let url: URL
    let hash: String
    var video: Bool { url.pathExtension == "mp4" }
    var sound: Bool { url.pathExtension == "wav" }
    var caption: Bool { url.pathExtension == "srt" }
    func validate() throws {
        guard url.resolvingSymlinksInPath().path == url.path,
              let meta = try? url.resourceValues(forKeys:[.isRegularFileKey,.fileSizeKey,.volumeIsLocalKey]),
              meta.isRegularFile == true, meta.volumeIsLocal == true, (meta.fileSize ?? 0) > 0,
              let handle = FileHandle(forReadingAtPath:url.path) else { throw invalid }
        defer { try? handle.close() }
        var sha = SHA256()
        while let block = try handle.read(upToCount:1048576), !block.isEmpty { sha.update(data:block) }
        guard sha.finalize().map({String(format:"%02x",$0)}).joined() == hash else { throw invalid }
    }
}
func assets(_ folder: String,_ name: String,_ hashes: [String]) throws -> [Asset] {
    let prefix = base+"/PROJETOS/"
    guard folder.hasPrefix(prefix), matches(name,"^Orbita-[A-F0-9]{8}$"), (1...24).contains(hashes.count) else { throw invalid }
    let parts = folder.dropFirst(prefix.count).components(separatedBy:"/")
    guard parts.count == 4, matches(parts[0],"^[a-f0-9]{20}$"), matches(parts[1],"^[a-f0-9]{8}-[a-f0-9-]{27}$"),
          parts[1].prefix(8).uppercased() == name.suffix(8), matches(parts[2],"^r[0-9]+$"),
          matches(parts[3],"^"+name+"-[a-zA-Z0-9]{6}$") else { throw invalid }
    var urls = [Asset]()
    var seen = Set<String>()
    for row in hashes {
        let kv = row.components(separatedBy:"=")
        guard kv.count == 2, matches(kv[0],"^(C(0[1-9]|1[0-9]|20)\\.mp4|(Voz|Musica|Efeito)\\.wav|Fala\\.srt)$"),
              matches(kv[1],"^[a-f0-9]{64}$"),seen.insert(kv[0]).inserted else { throw invalid }
        let asset = Asset(url:URL(fileURLWithPath:folder+"/"+kv[0]),hash:kv[1])
        if asset.video && kv[0] != String(format:"C%02d.mp4",urls.count+1) { throw invalid }
        try asset.validate()
        urls.append(asset)
    }
    guard urls.first?.video == true else { throw invalid }
    return urls
}

// Escopo de leitura: recortes da barra de título e da timeline de uma única janela.
// OCR local e efêmero. O utilitário nunca escreve a captura em disco.
@MainActor
func readRegion(_ win: SCWindow,_ region: CGRect,_ language: String,_ expected:String?=nil) async throws -> [(String,CGRect)] {
    let content=try await SCShareableContent.excludingDesktopWindows(true,onScreenWindowsOnly:true)
    guard let current=content.windows.first(where: {$0.windowID==win.windowID && $0.owningApplication?.processID==win.owningApplication?.processID && $0.isOnScreen && $0.frame==win.frame}),
          let display=content.displays.first(where:{$0.displayID==CGMainDisplayID()}),
          let pid=current.owningApplication?.processID, workspace.frontmostApplication?.processIdentifier==pid else { throw changed }
    let filter = SCContentFilter(display:display,including:[current])
    let cfg = SCStreamConfiguration()
    cfg.sourceRect = region.offsetBy(dx:current.frame.minX-display.frame.minX,dy:current.frame.minY-display.frame.minY)
    cfg.width = Int(region.width*2)
    cfg.height = Int(region.height*2)
    cfg.showsCursor = false
    cfg.capturesAudio = false

    let img = try await SCScreenshotManager.captureImage(contentFilter:filter,configuration:cfg)
    return try recognize(img,region,language,expected)
}
func recognize(_ img:CGImage,_ region:CGRect,_ language:String,_ expected:String?) throws -> [(String,CGRect)] {
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = false
    if let expected {req.customWords=[expected]}
    req.recognitionLanguages = language=="pt-BR" ? ["pt-BR","en-US"] : ["en-US"]
    try VNImageRequestHandler(cgImage:img,options:[:]).perform([req])
    return (req.results ?? []).compactMap { item in
        let choices=item.topCandidates(5)
        guard let candidate=choices.first(where:{$0.string==expected}) ?? choices.first,candidate.confidence >= 0.55 else { return nil }
        let b=item.boundingBox
        return (candidate.string.trimmingCharacters(in:.whitespacesAndNewlines),
                CGRect(x:region.minX+b.minX*region.width,y:region.minY+(1-b.maxY)*region.height,
                       width:b.width*region.width,height:b.height*region.height))
    }
}

// O arrasto parte do próprio Órbita e só oferece URLs locais, sempre como cópia.
// O destino fica limitado à timeline da janela verificada, sem arrastar do Finder.
@MainActor
final class Tray: NSView, NSDraggingSource {
    var files = [URL]()
    var check: () -> Bool = {false}
    var result: Bool?
    var started = false
    var destination = CGPoint.zero
    var initial = CGPoint.zero
    var motion: Timer?
    override func acceptsFirstMouse(for event:NSEvent?) -> Bool { true }
    func draggingSession(_ session:NSDraggingSession,sourceOperationMaskFor context:NSDraggingContext) -> NSDragOperation {
        return context == .outsideApplication && check() ? .copy : []
    }
    func ignoreModifierKeys(for session:NSDraggingSession) -> Bool { true }
    func draggingSession(_ session:NSDraggingSession,endedAt point:NSPoint,operation:NSDragOperation) {
        motion?.invalidate()
        // O destino Qt pode responder com .generic mesmo depois da inserção.
        // A operação é apenas um sinal de término, nunca prova de entrega.
        result = operation.contains(.copy) && check()
    }
    func post(_ kind: CGEventType,_ p: CGPoint){
        guard let e = CGEvent(mouseEventSource:nil,mouseType:kind,mouseCursorPosition:p,mouseButton:.left) else {return}
        e.flags = []
        e.post(tap:.cghidEventTap)
    }
    override func mouseDown(with event:NSEvent) {
        guard !started,check() else { return }
        started=true
        let items=files.map { url -> NSDraggingItem in
            let item=NSDraggingItem(pasteboardWriter:url as NSURL)
            item.setDraggingFrame(NSRect(x:4,y:4,width:22,height:22),contents:workspace.icon(forFile:url.path))
            return item
        }
        var i=0
        let timer=Timer(timeInterval:0.029,repeats:true) { [weak self] t in
            MainActor.assumeIsolated {
                guard let s=self else {t.invalidate();return}
                guard s.check() else {
                    t.invalidate()
                    s.post(.leftMouseUp,s.initial)
                    s.result=false
                    return
                }
                i+=1
                let progress=min(1,CGFloat(i)/18)
                let p=CGPoint(x:s.initial.x+(s.destination.x-s.initial.x)*progress,y:s.initial.y+(s.destination.y-s.initial.y)*progress)
                if i>31 {
                    t.invalidate()
                    s.post(.leftMouseUp,p)
                }else {s.post(.leftMouseDragged,p)}
            }
        }
        motion=timer
        RunLoop.main.add(timer,forMode:.common)
        let session=beginDraggingSession(with:items,event:event,source:self)
        session.animatesToStartingPositionsOnCancelOrFail=false
    }
}

@MainActor
final class Mount {
    let pid: pid_t
    let app: NSRunningApplication
    let root: AXUIElement
    let name: String
    let permit: String
    let deadline=ProcessInfo.processInfo.systemUptime+50
    var win:AXUIElement!
    var bounds=CGRect.zero
    var screen:SCWindow!
    var lane=CGPoint.zero
    init(_ project:String,_ path:String) throws {
        guard installed,version==validatedVersion,accessible,capture,
            running.count==1,let active=running.first,active.bundleIdentifier==appID,
            active.bundleURL?.resolvingSymlinksInPath()==installedURL?.resolvingSymlinksInPath(),
            !active.isTerminated,active.processIdentifier>0 else { throw unsupported }
        pid=active.processIdentifier
        app=active
        name=project
        permit=path
        root=AXUIElementCreateApplication(active.processIdentifier)
        AXUIElementSetMessagingTimeout(root,0.5)
    }
    func alive()->Bool {
        return fm.fileExists(atPath:permit) && unlocked() && AXIsProcessTrusted() && CGPreflightScreenCaptureAccess() &&
        !app.isTerminated && ProcessInfo.processInfo.systemUptime<deadline && workspace.frontmostApplication?.processIdentifier==pid
    }
    func verify() throws {
        guard alive() else {throw Stopped("O CapCut perdeu o foco ou a autorização terminou.")}
        // O Qt pode expor janelas auxiliares (ocultas e sem área de edição).
        // A área autorizada é a janela em foco, de mesmo PID, título, tamanho e posição.
        guard let window=win,belongs(window,to:pid),let focused=element(root,kAXFocusedWindowAttribute),
              belongs(focused,to:pid),CFEqual(focused,window),frame(focused)==bounds,
              role(focused)==kAXWindowRole,["CapCut",name].contains(title(focused)) else {
            throw Stopped("O foco saiu da janela do projeto. Volte para o editor do CapCut.")
        }
        guard value(focused,kAXMinimizedAttribute) as? Bool != true,
              value(focused,kAXModalAttribute) as? Bool != true,children(focused).allSatisfy({role($0) != kAXSheetRole}) else {throw changed}
    }
    func checkTitle() async throws {
        try verify()
        let nameRect=CGRect(x:bounds.width/2-180,y:0,width:360,height:36).integral
        let names=try await readRegion(screen,nameRect,"en-US",name)
        if !names.contains(where:{$0.0==name && abs($0.1.midX-bounds.width/2)<38}) {
            let narrow=CGRect(x:bounds.width/2-125,y:3,width:250,height:29).integral
            let again=try await readRegion(screen,narrow,"en-US",name)
            guard again.contains(where:{$0.0==name && abs($0.1.midX-bounds.width/2)<38}) else {throw projectFailure}
        }
        try verify()
    }
    func timeline() async throws -> [(String,CGRect)] {
        try await checkTitle()
        let box=CGRect(x:50,y:bounds.height*0.63,width:min(800,bounds.width-60),height:bounds.height*0.35).integral
        let rows=try await readRegion(screen,box,"pt-BR").map { row -> (String,CGRect) in
            let text=row.0.replacingOccurrences(of:" ",with:"").lowercased()
            if text.contains("mp4") || text.contains(".wav") {
                return (text.replacingOccurrences(of:"co",with:"c0").replacingOccurrences(of:"c0l.",with:"c01.").replacingOccurrences(of:"c0i.",with:"c01.").replacingOccurrences(of:"voz,wa",with:"voz.wa").replacingOccurrences(of:"música.",with:"musica."),row.1)
            }
            return row
        }
        try verify()
        return rows
    }
    func vacant(_ hits:[(String,CGRect)])->CGRect? {
        hits.first(where:{let s=$0.0.lowercased();return s.contains("arraste o material") || s.contains("drag material here") || s.contains("drag media here")})?.1
    }
    func inspect() async throws {
        guard unlocked(),fm.fileExists(atPath:permit) else {throw Stopped("Desbloqueie a sessão local para iniciar a montagem.")}
        if !app.isActive {
            guard app.activate(options:[.activateAllWindows]) else {throw Stopped("Ative o projeto do CapCut neste Mac e tente novamente.")}
            for _ in 0..<25 where !app.isActive {try await Task.sleep(nanoseconds:80_000_000)}
        }
        try await Task.sleep(nanoseconds:320_000_000)
        guard alive(),let w=element(root,kAXFocusedWindowAttribute),let r=frame(w),
              r.width>=1000,r.height>=660,CGDisplayBounds(CGMainDisplayID()).contains(r) else {
            throw Stopped("Deixe o editor do CapCut aberto e ampliado na tela principal do Mac.")
        }
        win=w;bounds=r
        try verify()
        let content=try await SCShareableContent.excludingDesktopWindows(true,onScreenWindowsOnly:true)
        let wins=content.windows.filter { $0.owningApplication?.processID==pid && $0.windowLayer==0 && $0.isOnScreen &&
            abs($0.frame.width-r.width)<3 && abs($0.frame.height-r.height)<3 &&
            abs($0.frame.minX-r.minX)<3 && abs($0.frame.minY-r.minY)<3 }
        guard wins.count==1,let current=wins.first,current.owningApplication?.bundleIdentifier==appID else {throw Stopped("Não reconheci uma única janela de edição no monitor principal.")}
        screen=current
        guard let empty=vacant(try await timeline()),empty.minX>85,empty.minX<210,empty.midY<r.height-76 else {
            throw Stopped("Não reconheci uma timeline vazia. Confira o projeto reservado e mantenha o layout padrão.")
        }
        lane=CGPoint(x:r.minX+max(90,empty.minX-47),y:r.minY+empty.midY)
        guard targeted(lane) else {throw Stopped("A faixa do CapCut está encoberta ou não ficou em primeiro plano. Deixe só o projeto reservado visível.")}
    }
    func targeted(_ target:CGPoint)->Bool {
        guard alive(),bounds.insetBy(dx:8,dy:8).contains(target),
              target.y>bounds.minY+bounds.height*0.60,target.x<bounds.minX+210 else {return false}
        // A superfície Qt de edição não expõe um filho AX para cada pixel.
        // Confirme a janela exata na frente, inclusive quando a região não tem filho AX.
        guard let window=screen,frame(win)==bounds,
              element(root,kAXFocusedWindowAttribute).map({CFEqual($0,win)})==true,
              let list=CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements],kCGNullWindowID) as? [[String:Any]],
              let top=list.first(where:{ row in
                  guard let obj=row[kCGWindowBounds as String] as? [String:Any],
                        let rect=CGRect(dictionaryRepresentation:obj as CFDictionary) else {return false}
                  return rect.contains(target) && (row[kCGWindowAlpha as String] as? Double ?? 0)>0 &&
                      (row[kCGWindowLayer as String] as? Int ?? 0)<=Int(NSWindow.Level.floating.rawValue)
              }),top[kCGWindowNumber as String] as? CGWindowID == window.windowID,
              top[kCGWindowOwnerPID as String] as? pid_t == pid else { return false }
        var found:AXUIElement?
        let hit=AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(),Float(target.x),Float(target.y),&found)
        if hit == .success, let item=found {return belongs(item,to:pid)}
        return hit == .noValue || hit == .cannotComplete || hit == .failure || hit == .notImplemented
    }
    func drop(_ group:[Asset],_ target:CGPoint) async throws {
        try await checkTitle()
        guard NSEvent.pressedMouseButtons==0 else {throw Stopped("Solte o botão do mouse ou do trackpad antes de montar.")}
        guard !group.isEmpty,targeted(target) else {throw Stopped("Não confirmei a área de destino de "+group[0].url.lastPathComponent+" na timeline.")}
        let origin=CGPoint(x:bounds.midX,y:lane.y-24)
        let pos=CGRect(x:origin.x-15,y:CGDisplayBounds(CGMainDisplayID()).height-origin.y-15,width:30,height:30)
        let panel=NSPanel(contentRect:pos,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        panel.isFloatingPanel=true;panel.level = .floating;panel.isReleasedWhenClosed=false
        panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary]
        let tray=Tray(frame:NSRect(origin:.zero,size:pos.size))
        tray.files=group.map{$0.url}
        tray.initial=origin;tray.destination=target
        tray.check={ [weak self] in self?.targeted(target)==true }
        panel.contentView=tray
        panel.orderFrontRegardless()
        defer {tray.motion?.invalidate();panel.orderOut(nil);panel.close()}
        try await Task.sleep(nanoseconds:170_000_000)
        try verify()
        guard targeted(target),NSEvent.pressedMouseButtons==0 else {throw changed}
        tray.post(.mouseMoved,origin)
        try await Task.sleep(nanoseconds:100_000_000)
        guard targeted(target),let front=CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements],kCGNullWindowID) as? [[String:Any]],
              front.first(where: { info in
                  guard let rect=info[kCGWindowBounds as String] as? [String:Any], let r=CGRect(dictionaryRepresentation:rect as CFDictionary) else { return false }
                  return r.contains(origin) && (info[kCGWindowAlpha as String] as? Double ?? 0)>0 && (info[kCGWindowLayer as String] as? Int ?? 0) <= Int(panel.level.rawValue)
              })?[kCGWindowNumber as String] as? Int == panel.windowNumber else {throw Stopped("A bandeja de envio não está visível. Verifique a janela.")}
        tray.post(.leftMouseDown,origin)
        for _ in 0..<60 {
            try await Task.sleep(nanoseconds:60_000_000)
            if tray.result != nil {break}
        }
        if tray.result==nil {tray.post(.leftMouseUp,origin)}
        if !tray.started {throw Stopped("Não consegui iniciar o arraste do Órbita para a timeline.")}
        guard tray.result != nil else {throw Stopped("O arraste não terminou. Confira a timeline antes de prosseguir.")}
        try await Task.sleep(nanoseconds:1_200_000_000)
        try verify()
        // A confirmação vem da leitura da faixa após o arraste, inclusive quando
        // o Qt não devolve .copy. Nunca repita o mesmo arraste para confirmar.
    }
    func mount(_ items:[Asset]) async throws -> [String:Any] {
        let clips=items.filter{$0.video}
        try await drop(clips,lane)
        func firstClip(_ rows:[(String,CGRect)]) -> CGRect? {
            rows.first(where:{($0.0.contains("01.mp4") || $0.0.contains("c01mp4")) &&
                 $0.1.minX>84 && $0.1.minX<209 && $0.1.midY>bounds.height*0.62})?.1
        }
        func observed(_ token:String,_ rows:[(String,CGRect)]) -> CGRect? {
            rows.first(where:{$0.0.lowercased().contains(token.lowercased())})?.1
        }
        var rows=try await timeline()
        guard vacant(rows)==nil,let bar=firstClip(rows) else {
            throw Stopped("Não confirmei o primeiro corte. Confira a timeline e o zoom. Não enviei as demais faixas.")
        }
        let checked=clips.allSatisfy { c in observed(c.url.lastPathComponent,rows) != nil }
        // O cabeçalho lateral cresce depois do primeiro clipe. Ancore na
        // borda inicial reconhecida, dentro da área de encaixe no quadro zero.
        let x=bounds.minX+bar.minX-4
        guard x>bounds.minX+80,x<bounds.minX+210 else {throw changed}
        for sound in items.filter({$0.sound}) {
            guard let start=firstClip(rows),abs(start.minX-bar.minX)<6,
                  observed(sound.url.lastPathComponent,rows)==nil else {throw changed}
            let bottom=rows.filter{$0.0.contains(".wav")}.map{$0.1.midY}.max()
            let audioY=(bottom.map{$0+49} ?? (start.midY+89))
            try await drop([sound],CGPoint(x:x,y:bounds.minY+audioY))
            rows=try await timeline()
            guard let landed=observed(sound.url.lastPathComponent,rows),
                  let now=firstClip(rows),landed.midY>now.midY, abs(landed.minX-now.minX)<22 else {
                throw Stopped("Confira a faixa "+sound.url.lastPathComponent+" no CapCut. O controle parou para evitar duplicação.")
            }
        }
        if let captions=items.first(where:{$0.caption}) {
            guard let start=firstClip(rows),abs(start.minX-bar.minX)<6 else {throw changed}
            let old=rows.filter{$0.1.midY<start.midY-8 && $0.0.count>2}.count
            try await drop([captions],CGPoint(x:x,y:bounds.minY+start.midY-22))
            let after=try await timeline()
            guard let now=firstClip(after),
                  after.filter({$0.1.midY<now.midY-8 && $0.0.count>2}).count>old else {
                throw Stopped("Confira se o CapCut criou a faixa de legendas. Só importe Fala.srt se ela estiver ausente.")
            }
        }
        return ["delivered":true,"observed":checked,"clips":clips.count,"audio":items.filter{$0.sound}.count,"captions":items.contains(where:{$0.caption})]
    }
}
// A abertura não refaz a montagem. Na transição entre a biblioteca e o
// editor, o Qt pode não ter nenhuma janela em foco por alguns instantes.
@MainActor
func showDraft(_ name:String,_ permit:String) async throws {
    guard matches(name,"^Orbita-[A-F0-9]{8}$"),installed,version==validatedVersion,accessible,capture,
          running.count==1,let app=running.first, app.bundleIdentifier==appID,
          app.bundleURL?.resolvingSymlinksInPath().path=="/Applications/CapCut.app",
          app.processIdentifier>0 else {throw unsupported}
    let pid=app.processIdentifier, root=AXUIElementCreateApplication(pid)
    AXUIElementSetMessagingTimeout(root,0.55)
    let library=fm.homeDirectoryForCurrentUser.appendingPathComponent("Movies/CapCut/User Data/Projects/com.lveditor.draft")
    let draft=library.appendingPathComponent(name)
    let lock=draft.appendingPathComponent(".locked").path
    let info=draft.appendingPathComponent("draft_info.json")
    guard info.resolvingSymlinksInPath().path==info.path,fm.fileExists(atPath:info.path) else {throw invalid}
    func now()->Double {ProcessInfo.processInfo.systemUptime}
    let deadline=now()+20
    var issue="O CapCut não exibiu a biblioteca ou o editor. Verifique se há um aviso aberto."
    func check() throws {
        guard fm.fileExists(atPath:permit) else {throw Stopped("A autorização da abertura foi encerrada.")}
        guard unlocked() else {throw Stopped("O Mac precisa estar desbloqueado para abrir a timeline.")}
        guard !app.isTerminated,AXIsProcessTrusted(),CGPreflightScreenCaptureAccess() else {throw unsupported}
        guard now()<deadline else {throw Stopped(issue)}
    }
    // A biblioteca fica atrás do navegador. Não ativar o aplicativo,
    // elevar a janela ou enviar eventos globais para recuperá-la.
    func window()->AXUIElement? {
        func valid(_ w:AXUIElement)->Bool {
            guard belongs(w,to:pid),let b=frame(w),b.width>700,b.height>400,
                  ["CapCut",name].contains(title(w)),
                  value(w,kAXMinimizedAttribute) as? Bool != true,
                  value(w,kAXModalAttribute) as? Bool != true,
                  !children(w).contains(where:{role($0)==kAXSheetRole}) else {return false}
            return true
        }
        // O Qt mantém janelas auxiliares ocultas em AXWindows. Verificar
        // primeiro a janela real do próprio app, mesmo em segundo plano.
        for key in [kAXFocusedWindowAttribute,kAXMainWindowAttribute] {
            guard let w=element(root,key) else {continue}
            if valid(w) {return w}
            if value(w,kAXModalAttribute) as? Bool==true {return nil}
        }
        let windows=(value(root,kAXWindowsAttribute) as? [AXUIElement] ?? []).filter(valid)
        return windows.count==1 ? windows.first : nil
    }
    func find(_ e:AXUIElement,_ depth:Int,_ match:(AXUIElement)->Bool)->AXUIElement? {
        if match(e){return e}
        if depth>0 {for child in children(e){if let hit=find(child,depth-1,match){return hit}}}
        return nil
    }
    func editor(_ w:AXUIElement)->Bool {
        find(w,5,{ e in
            let labels=listing(e)
            return ["currentProgress","MTLSText:","MTLSVideoP:","PlayerPlayBtn","MTLSAudio:"].contains{labels.contains($0)}
        }) != nil
    }
    func listing(_ e:AXUIElement)->String {
        func words(_ data:CFTypeRef?)->String {
            if let parts=data as? [String] {return parts.joined(separator:" ")}
            if let attributed=data as? NSAttributedString {return attributed.string}
            return data as? String ?? ""
        }
        return [kAXValueAttribute,kAXTitleAttribute,kAXDescriptionAttribute,kAXHelpAttribute,kAXIdentifierAttribute,"AXValueDescription"].map{words(value(e,$0))}.joined(separator:" ")
    }
    var ocrCount=0
    func locate(_ win:SCWindow,_ list:AXUIElement) async throws -> CGPoint? {
        // Só a janela do CapCut, mesmo quando encoberta pelo navegador.
        let b=win.frame, all=CGRect(origin:.zero,size:b.size)
        let filter=SCContentFilter(desktopIndependentWindow:win)
        let cfg=SCStreamConfiguration()
        cfg.width=Int(b.width*2);cfg.height=Int(b.height*2)
        cfg.showsCursor=false;cfg.capturesAudio=false;cfg.ignoreShadowsSingleWindow=true
        let img=try await SCScreenshotManager.captureImage(contentFilter:filter,configuration:cfg)
        var regions=[CGRect(x:0,y:b.height*0.5,width:b.width,height:b.height*0.5).integral.intersection(all)]
        if let area=frame(list)?.offsetBy(dx:-b.minX,dy:-b.minY).intersection(all),area.width>80,area.height>30 {
            regions.insert(CGRect(x:area.minX,y:area.minY,width:min(area.width,435),height:min(area.height+46,260)).integral.intersection(all),at:0)
        }
        regions.insert(CGRect(x:0,y:max(0,b.height-225),width:min(590,b.width),height:225).integral.intersection(all),at:0)
        regions.append(all)
        for region in regions {
            try check()
            guard let crop=img.cropping(to:region.applying(.init(scaleX:2,y:2))) else {continue}
            let rows=try recognize(crop,region,"en-US",name)
            ocrCount=max(ocrCount,rows.filter{$0.0.lowercased().contains("orbita")}.count)
            let found=rows.filter{$0.0==name}
            if found.count==1,let r=found.first?.1,r.minY>100,r.width>40,r.width<210,r.height<30 {
                return CGPoint(x:b.minX+r.midX,y:b.minY+r.minY-52)
            }
        }
        return nil
    }
    // Em segundo plano, o AppKit precisa da posição dentro da janela
    // além da posição de tela. A origem local do evento Quartz fica no topo.
    typealias SetLocalPoint = @convention(c) (CGEvent, CGPoint) -> Void
    let pointSetter=dlsym(UnsafeMutableRawPointer(bitPattern:-2),"CGEventSetWindowLocation").map{
        unsafeBitCast($0,to:SetLocalPoint.self)
    }
    func mouse(_ kind:NSEvent.EventType,_ win:SCWindow,_ point:CGPoint) throws -> CGEvent {
        guard let setPoint=pointSetter else {throw Stopped("Este macOS não disponibilizou o controle de janela em segundo plano.")}
        let local=CGPoint(x:point.x-win.frame.minX,y:point.y-win.frame.minY)
        let count=kind == .mouseMoved ? 0 : 1
        let isBackground = !app.isActive
        guard let event=NSEvent.mouseEvent(with:kind,location:.zero,modifierFlags:[],timestamp:now(),
                    windowNumber:Int(win.windowID),context:nil,eventNumber:1,clickCount:count,
                    pressure:kind == .leftMouseDown ? 1 : 0)?.cgEvent else {throw changed}
        event.location=point
        setPoint(event,local)
        event.setIntegerValueField(.eventTargetUnixProcessID,value:Int64(pid))
        event.setIntegerValueField(.mouseEventWindowUnderMousePointer,value:Int64(win.windowID))
        event.setIntegerValueField(.mouseEventWindowUnderMousePointerThatCanHandleThisEvent,value:Int64(win.windowID))
        event.setIntegerValueField(.mouseEventClickState,value:Int64(count))
        event.setIntegerValueField(.mouseEventButtonNumber,value:0)
        // Gesto do macOS para operar uma janela coberta, sem ativá-la.
        event.flags=isBackground ? .maskCommand : []
        return event
    }
    var returned=false,clicked=false,stable:AXUIElement?
    var stage="janela", titlesCount=0, cardsCount=0, windowsCount=0, lockSeen=false
    defer {
        // Diagnóstico sem títulos, coordenadas, textos, mídia ou capturas.
        let progress="ocr=\(ocrCount) etapa=\(stage) titulos=\(titlesCount) cartoes=\(cardsCount) janelas=\(windowsCount) emUso=\(lockSeen)"
        try? Data(progress.utf8).write(to:URL(fileURLWithPath:permit).deletingLastPathComponent().appendingPathComponent("estado"),options:.withoutOverwriting)
    }
    while now()<deadline {
        try await Task.sleep(for:.milliseconds(180))
        try check()
        guard let w=window(),let b=frame(w) else {stable=nil;continue}
        if stable.map({CFEqual($0,w)}) != true {stable=w;stage="estabilizar";continue}
        if stage=="estabilizar" {stage="conteudo"}
        if fm.fileExists(atPath:lock) {
            lockSeen=true;stage="editor"
            issue="O CapCut carregou a cópia, mas não confirmou o editor da timeline."
            if editor(w),window().map({CFEqual($0,w)})==true,fm.fileExists(atPath:lock) {try check();return}
            continue
        }
        if clicked {
            if editor(w) {issue="O editor abriu sem confirmar que a cópia está em uso."}
            continue
        }
        if let list=find(w,5,{listing($0).contains("HomePageDraftTitle:"+name)}) ?? find(w,5,{text($0,kAXDescriptionAttribute)=="HomePageDraft" || listing($0).contains("HomePageDraftTitle:")}) {
            stage="lista"
            issue="A biblioteca do CapCut não exibiu a cópia nova a tempo."
            let names=listing(list)
            titlesCount=names.components(separatedBy:"Orbita-").count-1
            // O Qt pode devolver AXValue vazio atrás de outra janela.
            // Exigir duas leituras visuais exatas no mesmo lugar nesse caso.
            let named=names.contains("HomePageDraftTitle:"+name+" ")
            let content=try await SCShareableContent.excludingDesktopWindows(true,onScreenWindowsOnly:false)
            let matches=content.windows.filter { win in
                win.owningApplication?.processID==pid && win.owningApplication?.bundleIdentifier==appID &&
                win.windowLayer==0 && abs(win.frame.width-b.width)<3 && abs(win.frame.height-b.height)<3 &&
                abs(win.frame.minX-b.minX)<3 && abs(win.frame.minY-b.minY)<3
            }
            let wins=matches.count>1 ? matches.filter{$0.isOnScreen} : matches
            stage="geometria"; windowsCount=wins.count
            issue="A janela da biblioteca mudou de tamanho ou de monitor."
            guard wins.count==1,let win=wins.first else {continue}
            issue="A cópia aparece na biblioteca, mas o título do cartão não ficou legível."
            stage="leitura"
            guard let point=try await locate(win,list) else {
                try await Task.sleep(for:.milliseconds(320))
                continue
            }
            cardsCount+=1;stage="cartao"
            func ready()->Bool {
                !app.isTerminated && window().map({CFEqual($0,w)})==true && frame(w)==b &&
                b.insetBy(dx:8,dy:8).contains(point) && listing(list)==names &&
                !fm.fileExists(atPath:lock)
            }
            issue="O cartão da edição mudou de posição."
            try check()
            guard ready() else {continue}
            if !named {
                guard let again=try await locate(win,list),hypot(again.x-point.x,again.y-point.y)<3,ready() else {continue}
            }
            try check()
            // Usar a ação nativa se o Qt expuser um cartão individual.
            // Nunca pressionar a grade inteira, mesmo que o título esteja nela.
            if named,let box=frame(list),box.contains(point),box.width<245,box.height<300,
               box.width>55,box.height>50,belongs(list,to:pid),titlesCount<=2,ready(),
               AXUIElementPerformAction(list,kAXPressAction as CFString) == .success {
                clicked=true;stable=nil;stage="cartaoAX"
                issue="O CapCut não confirmou a abertura do cartão na timeline."
                continue
            }
            // Somente o processo e a janela validados recebem o gesto.
            try mouse(.mouseMoved,win,point).postToPid(pid)
            try await Task.sleep(for:.milliseconds(120))
            try check()
            guard ready() else {continue}
            let down=try mouse(.leftMouseDown,win,point)
            let up=try mouse(.leftMouseUp,win,point)
            clicked=true;stable=nil;stage="selecionado"
            issue="O CapCut não confirmou a entrada na timeline depois de selecionar o cartão."
            down.postToPid(pid)
            try? await Task.sleep(for:.milliseconds(75))
            if !app.isTerminated {up.postToPid(pid)}
        }else if !returned,editor(w) {
            stage="voltar"
            issue="O editor atual não disponibilizou a volta à biblioteca do CapCut."
            guard let menu=element(root,kAXMenuBarAttribute),
                  let back=find(menu,5,{ e in
                      text(e,kAXIdentifierAttribute)=="onFileHomePageTriggered:" ||
                      (role(e)==kAXMenuItemRole && ["Voltar à página inicial","Voltar à página Inicial","Back to home page"].contains(title(e)))
                  }) else {continue}
            try check()
            guard window().map({CFEqual($0,w)})==true,!fm.fileExists(atPath:lock),
                  AXUIElementPerformAction(back,kAXPressAction as CFString) == .success else {throw changed}
            issue="O CapCut não terminou de voltar à biblioteca. Confira se há um aviso aberto."
            returned=true;stable=nil;stage="aguardar"
        }
    }
    throw Stopped(issue)
}

@MainActor
func performCommand() async {
do {
    let args=Array(CommandLine.arguments.dropFirst())
    guard let permit=args.last,permit.hasPrefix(base+"/Controlador/run-"),
          permit.hasSuffix("/ativo"),fm.fileExists(atPath:permit),URL(fileURLWithPath:permit).resolvingSymlinksInPath().path==permit else {throw invalid}
    if args.count==2 && args[0]=="probe" {
        emit(["installed":installed,"version":version,"running":!running.isEmpty,
              "accessibility":accessible,"capture":capture,"controller":installed && version==validatedVersion && accessible && capture])
    }else if args.count==3 && args[0]=="showDraft" {
        try await showDraft(args[1],permit)
        emit(["opened":args[1]])
    }else if args.count>=5 && ["mount","inspect"].contains(args[0]) {
        _=NSApplication.shared
        NSApp.setActivationPolicy(.accessory)
        let items=try assets(args[2],args[1],Array(args.dropFirst(3).dropLast()))
        let controller=try Mount(args[1],permit)
        try await controller.inspect()
        if args[0]=="inspect" {emit(["empty":true])}
        else {emit(try await controller.mount(items))}
    }else{throw invalid}
}catch let error as Stopped {emit(["error":error.message])}
catch{emit(["error":"Não consegui validar a janela do CapCut. Confira a captura da janela e os arquivos."])}


    fflush(stdout)
    exit(0)
}
let helper=NSApplication.shared
helper.setActivationPolicy(.accessory)
Task { @MainActor in await performCommand() }
helper.run()
