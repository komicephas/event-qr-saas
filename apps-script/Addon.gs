function onAddonHome() {
  var section = CardService.newCardSection()
    .setHeader('Event QR Manager')
    .addWidget(
      CardService.newTextParagraph().setText(
        'Automatise la creation des tickets QR, email participant et check-in pour Google Forms/Sheets.'
      )
    )
    .addWidget(
      CardService.newTextButton()
        .setText('Generer tickets manquants')
        .setOnClickAction(CardService.newAction().setFunctionName('addonBackfill'))
    )
    .addWidget(
      CardService.newTextButton()
        .setText('Verifier API')
        .setOnClickAction(CardService.newAction().setFunctionName('addonApiHealth'))
    );

  return CardService.newCardBuilder().addSection(section).build();
}

function addonBackfill() {
  backfillTickets();
  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText('Generation terminee'))
    .build();
}

function addonApiHealth() {
  try {
    var res = UrlFetchApp.fetch(SETTINGS.API_BASE_URL + '/health', { muteHttpExceptions: true });
    var code = res.getResponseCode();
    return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText('API status: ' + code))
      .build();
  } catch (err) {
    return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText('API unreachable'))
      .build();
  }
}
