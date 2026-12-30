# Record Cabinet for Android

The phone app, built with Expo and React Native. It uses the same API and database as the website.

## Run it on your phone over USB

1. On the phone, turn on **Developer options > USB debugging** and plug it into the PC.
2. Start the API. From the repository root:
   `dotnet run --project RecordCabinet.Server --launch-profile http`
3. In this folder, run `npm install` once, then `npm run usb`.

The script opens the app in Expo Go, installing Expo Go if needed. The phone reaches the API through
the cable, so nothing needs to be hosted.

## Use a different server

Set `EXPO_PUBLIC_API_URL` in `.env.local`, for example `EXPO_PUBLIC_API_URL=https://example.com`.
Installed release builds only allow HTTPS addresses.
