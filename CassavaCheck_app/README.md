# CassavaCheck: offline cassava leaf disease detector (PWA)

A Progressive Web App that runs a MobileNetV3-Large model (TensorFlow.js, float16, about 6 MB)
fully on the phone. After the first visit, it works with no internet.

## Put it online for free (GitHub Pages)
1. Sign in to github.com, click **+ → New repository**, name it `cassavacheck`, choose **Public**, click **Create repository**.
2. On the new repository page click **uploading an existing file**.
3. Unzip `CassavaCheck_app.zip` on your computer, open the `cassava-app` folder, select **everything inside it**
   (index.html, app.js, styles.css, sw.js, manifest.webmanifest, README.md and the folders icons, lib, model)
   and drag it all into the upload area. Click **Commit changes**.
4. Go to **Settings → Pages**. Under *Branch*, choose **main** and **/ (root)**, then **Save**.
5. After 1-2 minutes your app is live at: `https://<your-github-username>.github.io/cassavacheck/`

## Install on an Android phone
1. Open the link above in **Chrome** on the phone (with internet, once).
2. Tap **Install app on this phone** in the app, or Chrome menu (⋮) → **Add to Home screen / Install app**.
3. Turn on airplane mode and open CassavaCheck from the home screen: it still works.

## Test without a phone
Open the link in Chrome on a computer, press **F12**, click the phone icon (device toolbar), and choose a phone such as *Pixel 7*.
Use **Choose from gallery** to test with leaf photos saved on the computer.

## Measuring speed for the report
Check one leaf, open **Speed test (for the project report)**, and tap **Run speed test**.
Record the median time, the device model and the backend (webgl = phone GPU, cpu = processor).

## Updating the model later
Replace the four files in `model/` with a new `cassava_web_model.zip` export, and in `sw.js`
change `cassavacheck-v3` to `cassavacheck-v4` so phones download the new version.
