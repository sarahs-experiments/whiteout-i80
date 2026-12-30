# Shared scoreboard in a Google Sheet

1. Go to [sheets.new](https://sheets.new) and name the sheet, for example `Whiteout scores`.
2. Open **Extensions > Apps Script**. Delete what is there and paste in everything from `Code.gs`. Click **Save**.
3. Click **Deploy > New deployment**. Next to **Select type**, click the gear and choose **Web app**.
4. Set **Execute as** to **Me** and **Who has access** to **Anyone**. Click **Deploy** and approve access to your own sheet.
5. Copy the **Web app URL** (it ends in `/exec`) and put it in `config.js`.

The sheet stays private: players only see the top ten and the city counts. To remove a score, delete its row. The web app address is visible to anyone who looks at the game's code, so somebody could send made-up scores to it.

If you change `Code.gs` later, use **Deploy > Manage deployments > Edit > New version**, which keeps the same address.
