// The newest sign-in code sent to output.email (Mailpit, the local stack's mailbox)
const search = http.get(
  MAILPIT + '/api/v1/search?query=' + encodeURIComponent('to:' + output.email),
);
const id = json(search.body).messages[0].ID;
const mail = json(http.get(MAILPIT + '/api/v1/message/' + id).body);
output.code = /\b(\d{6})\b/.exec(mail.Text)[1];
