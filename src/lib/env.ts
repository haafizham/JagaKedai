export function trustedOrigin(value: string | undefined){
  if (!value) throw Error('Origin belum disiapkan')
  const url = new URL(value)
  if (url.origin !== value || !(url.protocol==='https:' ||
    (url.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(url.hostname)))) {
    throw Error('Origin tidak sah')
  }
  return value
}
export function synthetic(env: NodeJS.ProcessEnv){
  return env.JK_TEST_SCOPE==='synthetic-isolated-v1' &&
    /^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(env.APP_ORIGIN??'') &&
    env.APP_ORIGIN===env.JK_TEST_ORIGIN && env.AI_ENABLED==='false' && env.TELEGRAM_ENABLED==='false'
}
