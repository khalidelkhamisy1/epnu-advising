// Apple Vision OCR (macOS, Arabic + English).  swift ocr.swift list.txt out.json
// list.txt = one image path per line. out.json = [{"img":path,"w":W,"h":H,"items":[{"s":text,"c":confidence,"box":[x,y,w,h]}]}]
// box in PIXELS, origin top-left.
import Foundation
import Vision
import AppKit

let args = CommandLine.arguments
let paths = try! String(contentsOfFile: args[1], encoding: .utf8).split(separator: "\n").map(String.init).filter { !$0.isEmpty }
var out: [[String: Any]] = []
for p in paths {
    guard let img = NSImage(contentsOfFile: p), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { continue }
    let W = Double(cg.width), H = Double(cg.height)
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = true
    if #available(macOS 14.0, *) { req.recognitionLanguages = ["ar-SA", "en-US"]; req.automaticallyDetectsLanguage = true }
    let h = VNImageRequestHandler(cgImage: cg, options: [:])
    try? h.perform([req])
    var items: [[String: Any]] = []
    for o in req.results ?? [] {
        guard let c = o.topCandidates(1).first else { continue }
        let b = o.boundingBox
        items.append(["s": c.string, "c": Double(c.confidence),
                      "box": [b.minX * W, (1 - b.maxY) * H, b.width * W, b.height * H].map { ($0 * 10).rounded() / 10 }])
    }
    out.append(["img": p, "w": W, "h": H, "items": items])
}
let data = try! JSONSerialization.data(withJSONObject: out, options: [.prettyPrinted])
try! data.write(to: URL(fileURLWithPath: args[2]))
print("ocr:", out.count, "images")
