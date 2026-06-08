use aes_gcm::{
    aead::{Aead, AeadCore, KeyInit, OsRng},
    Aes256Gcm, Key, Nonce,
};
use base64::{engine::general_purpose::STANDARD as B64, Engine};

pub fn encrypt(data: &str, key_bytes: &[u8]) -> Result<String, String> {
    let key = Key::<Aes256Gcm>::from_slice(key_bytes);
    let cipher = Aes256Gcm::new(key);
    let nonce = Aes256Gcm::generate_nonce(&mut OsRng);

    let ciphertext = cipher
        .encrypt(&nonce, data.as_bytes())
        .map_err(|e| format!("encrypt error: {e}"))?;

    let mut out = nonce.to_vec();
    out.extend_from_slice(&ciphertext);
    Ok(B64.encode(&out))
}

pub fn decrypt(encoded: &str, key_bytes: &[u8]) -> Result<String, String> {
    let data = B64.decode(encoded).map_err(|e| format!("base64 decode: {e}"))?;
    if data.len() < 12 {
        return Err("invalid ciphertext".into());
    }
    let nonce = Nonce::from_slice(&data[..12]);
    let key = Key::<Aes256Gcm>::from_slice(key_bytes);
    let cipher = Aes256Gcm::new(key);

    let plaintext = cipher
        .decrypt(nonce, &data[12..])
        .map_err(|e| format!("decrypt error: {e}"))?;

    String::from_utf8(plaintext).map_err(|e| format!("utf8: {e}"))
}

pub fn load_or_create_key(app_data_dir: &std::path::Path) -> Result<Vec<u8>, String> {
    let key_path = app_data_dir.join(".enc_key");
    if key_path.exists() {
        let encoded = std::fs::read_to_string(&key_path)
            .map_err(|e| format!("read key: {e}"))?;
        return B64.decode(encoded.trim()).map_err(|e| format!("decode key: {e}"));
    }

    std::fs::create_dir_all(app_data_dir).map_err(|e| format!("mkdir: {e}"))?;

    use rand::RngCore;
    let mut key = vec![0u8; 32];
    OsRng.fill_bytes(&mut key);
    std::fs::write(&key_path, B64.encode(&key)).map_err(|e| format!("write key: {e}"))?;
    Ok(key)
}
