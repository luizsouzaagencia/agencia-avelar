import Foundation
import AVFAudio
import Speech

// One input, one output. No microphone entitlement, file URL or network recognizer.
@main struct VoicePT {
    static func main() async {
        do {
            guard SpeechTranscriber.isAvailable,
                  await SpeechTranscriber.installedLocales.contains(where: {
                      $0.language.languageCode?.identifier == "pt" && $0.region?.identifier == "BR"
                  }) else { exit(2) }
            let mod = SpeechTranscriber(locale:Locale(identifier:"pt_BR"),preset:.transcription)
            let analyzer = SpeechAnalyzer(modules:[mod])
            guard let fmt = AVAudioFormat(commonFormat:.pcmFormatInt16,sampleRate:16000,channels:1,interleaved:false) else {exit(3)}
            try await analyzer.prepareToAnalyze(in:fmt)
            let data = await Task.detached {FileHandle.standardInput.readDataToEndOfFile()}.value
            guard data.count >= 8000, data.count <= 32_000 * 28, data.count % 2 == 0,
                  let buffer = AVAudioPCMBuffer(pcmFormat:fmt,frameCapacity:AVAudioFrameCount(data.count/2)) else {exit(3)}
            buffer.frameLength=buffer.frameCapacity
            data.copyBytes(to:UnsafeMutableRawBufferPointer(start:buffer.int16ChannelData![0],count:data.count))
            let result = Task {
                var segments = [String]()
                for try await r in mod.results where r.isFinal {segments.append(String(r.text.characters))}
                return segments.joined(separator:" ")
            }
            let pair=AsyncStream<AnalyzerInput>.makeStream()
            pair.continuation.yield(AnalyzerInput(buffer:buffer))
            pair.continuation.finish()
            _ = try await analyzer.analyzeSequence(pair.stream)
            try await analyzer.finalizeAndFinishThroughEndOfInput()
            FileHandle.standardOutput.write(Data(((try await result.value)+"\n").utf8))
        } catch {exit(4)}
    }
}
