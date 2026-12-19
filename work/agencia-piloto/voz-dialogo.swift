import Foundation
import FoundationModels

// No tools, no transcripts on disk. One ephemeral session per answer.
@main struct Resposta {
    struct Input: Decodable {let agent: String; let task: String; let context: String; let question: String}
    static func main() async {
        guard case .available = SystemLanguageModel.default.availability,
              SystemLanguageModel.default.supportsLocale(Locale(identifier:"pt_BR")) else { exit(2) }
        do {
            let session=LanguageModelSession(instructions:"Você é da Órbita. Português brasileiro. Só uma resposta breve e concreta, até oito palavras. Não invente ações.")
            session.prewarm()
            let input=await Task.detached {readLine()}.value
            guard let line = input,line.utf8.count<20000 else {exit(3)}
            let data=try JSONDecoder().decode(Input.self,from:Data(line.utf8))
            let context = data.context.isEmpty ? "" : "Contexto: \(data.context)\n"
            let prompt = "\(data.agent). \(data.task)\n\(context)\(data.question)"
            let answer=try await session.respond(to:prompt,options:GenerationOptions(sampling:.greedy,maximumResponseTokens:72))
            let output=answer.content.trimmingCharacters(in:.whitespacesAndNewlines)
            guard output.count<=350 && !output.isEmpty else {exit(4)}
            FileHandle.standardOutput.write(Data((output+"\n").utf8))
        } catch {exit(5)}
    }
}
