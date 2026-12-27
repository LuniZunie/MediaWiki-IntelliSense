declare global {
    namespace OO.ui {
        /**
         * Get the window manager shared by OO.ui.alert(), OO.ui.confirm() and OO.ui.prompt().
         * It is created and added to the page on first use.
         */
        function getWindowManager(): WindowManager;

        /** Get the element that dialogs and popups should be attached to. */
        function getTeleportTarget(): HTMLElement;

        interface WindowParts {
            /** Head of the window, such as a dialog's title bar. */
            $head: JQuery;
            /** Body of the window. Append your own content here in initialize(). */
            $body: JQuery;
            /** Foot of the window. */
            $foot: JQuery;
        }

        namespace Window {
            interface Props extends WindowParts {}
        }
    }
}

export {};
