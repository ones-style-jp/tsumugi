import Foundation
import PDFKit
import AppKit
let a = CommandLine.arguments
let doc = PDFDocument(url: URL(fileURLWithPath: a[1]))!
for i in 0..<doc.pageCount {
  let pg = doc.page(at: i)!
  let img = pg.thumbnail(of: NSSize(width: 900, height: 1273), for: .mediaBox)
  let rep = NSBitmapImageRep(data: img.tiffRepresentation!)!
  let d = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.8])!
  try! d.write(to: URL(fileURLWithPath: "\(a[2])/p\(i+1).jpg"))
}
print("pages", doc.pageCount)
