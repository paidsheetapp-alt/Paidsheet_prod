import UIKit
import Capacitor
import FirebaseCore
import FirebaseMessaging

// NOTE: `import FirebaseCore` / `import FirebaseMessaging` will not resolve until the
// Firebase iOS SDK Swift Package is added in Xcode (File ▸ Add Package Dependencies ▸
// https://github.com/firebase/firebase-ios-sdk ▸ add the `FirebaseMessaging` product).
// See IOS_SETUP.md for the exact steps. Everything below is wired and ready for it.

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, MessagingDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Initialise Firebase as early as possible.
        FirebaseApp.configure()
        Messaging.messaging().delegate = self
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
    }

    func applicationWillTerminate(_ application: UIApplication) {
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

    // MARK: - Push notifications (APNs → FCM bridge)
    //
    // The backend targets devices by *Firebase Cloud Messaging* registration token
    // (FCM v1 API). The @capacitor/push-notifications plugin, on iOS, would normally
    // hand the JS layer the raw APNs token. To keep the existing FCM backend working
    // unchanged, we hand Firebase the APNs token, then feed the resulting FCM token
    // back into the plugin's `registration` listener via NotificationCenter.

    func application(_ application: UIApplication,
                     didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        // Give the APNs token to Firebase so it can mint an FCM token.
        Messaging.messaging().apnsToken = deviceToken
    }

    func application(_ application: UIApplication,
                     didFailToRegisterForRemoteNotificationsWithError error: Error) {
        // Forward the failure so the JS `registrationError` listener fires.
        NotificationCenter.default.post(
            name: .capacitorDidFailToRegisterForRemoteNotifications,
            object: error
        )
    }

    // Fired by Firebase whenever the FCM token is created or rotated. This is what
    // pushNotifications.ts registers with the backend (/api/auth/register-device).
    func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        guard let fcmToken = fcmToken else { return }
        NotificationCenter.default.post(
            name: .capacitorDidRegisterForRemoteNotifications,
            object: fcmToken
        )
    }
}
