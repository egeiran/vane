import AppIntents
import Foundation
internal import ExpoAppIntents

/// «Registrer kjøp»: kjøres av en automatisering i Snarveier (Transaksjon) når man betaler med
/// Apple Pay. Kjøpet legges i køen til appen, og et varsel spør om kategori. Appen åpnes ikke.
///
/// Navnet på kallet og nøklene må være de samme som i `src/lib/purchaseIntents.ts`. Ikke endre
/// typenavnet eller navnene på parameterne: da slutter automatiseringer som allerede er satt opp,
/// å virke.
///
/// Alle parameterne er valgfrie. En automatisering kan ikke spørre om noe, så mangler et beløp
/// eller et sted i transaksjonen, ville en påkrevd parameter fått hele automatiseringen til å
/// feile. Da registreres kjøpet likevel, og man fyller inn resten i appen.
///
/// Beløpet tas imot som valutabeløp (`total`), slik Transaksjon gir det. Før var det tekst
/// (`amount`), men da må Snarveier gjøre beløpet om til tekst før Vane kalles, og det krasjer av og
/// til (iOS 26.6, i `WFCurrencyAmountContentItem`), så kjøpet aldri kommer inn. `amount` står igjen
/// under «Vis mer» for automatiseringer som er satt opp med den, og brukes bare når `total` mangler.
/// Står beløpet fortsatt der, gjør Snarveier det om til tekst og kan krasje, så den skal stå tom.
///
/// Tittelen og navnene på parameterne vises på telefonens språk: den norske teksten under er nøkkelen,
/// og den engelske står i `locales/en.json` (Localizable.strings). Bare teksten som vises, oversettes.
struct LogPurchaseIntent: AppIntent {
  static let title: LocalizedStringResource = "Registrer kjøp"
  static let openAppWhenRun: Bool = false

  @Parameter(title: "Beløp")
  var total: IntentCurrencyAmount?

  @Parameter(title: "Beløp som tekst")
  var amount: String?

  @Parameter(title: "Sted")
  var merchant: String?

  static var parameterSummary: some ParameterSummary {
    Summary("Registrer \(\.$total) hos \(\.$merchant)") {
      \.$amount
    }
  }

  @MainActor
  func perform() async throws -> some IntentResult {
    // Er Penger slått av i appen, lagres kjøpet likevel, men uten varsel og uten tall i widgetene.
    let moneyEnabled = PurchaseConfig.load().moneyEnabled
    // Før kjøpet legges i køen: kjører appen, synker den widgetene med riktig tall straks etterpå.
    if moneyEnabled {
      WaitingCount.adjust(by: 1)
    }
    // Køen og varselet tar beløpet som tekst, så et valutabeløp skrives slik `parseAmount` leser det.
    let amountText = total.map { PurchaseText.amountText($0.amount, currency: $0.currencyCode) } ?? amount ?? ""
    let merchantText = merchant ?? ""
    let purchaseId = await AppIntentDispatcher.shared.dispatch(
      name: "logPurchase",
      params: ["amount": .string(amountText), "merchant": .string(merchantText)]
    )
    if moneyEnabled {
      await PurchaseNotifications.notify(purchaseId: purchaseId, amount: amountText, merchant: merchantText, at: Date())
    }
    return .result()
  }
}
