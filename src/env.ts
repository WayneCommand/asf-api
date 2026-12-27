export interface Env {
	/**
	 * Steam hosts that the Worker may proxy. The mitmproxy addon sends the
	 * original host in X-ASF-Origin-Host.
	 */
	ALLOWED_STEAM_HOSTS?: string[];
}

export interface AppContext {
	Bindings: Env;
}
