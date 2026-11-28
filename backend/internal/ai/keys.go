package ai

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"errors"
)

var (
	ErrKeyUnavailable = errors.New("Шифрование ключей не настроено")
	errKeyUnreadable  = errors.New("Не удалось прочитать сохранённый ключ")
)

const providerKeyContext = "domobeton-ai-provider-key"

func newKeyCipher(encoded string) cipher.AEAD {
	key, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil || len(key) != 32 {
		return nil
	}
	block, _ := aes.NewCipher(key)
	codec, _ := cipher.NewGCM(block)
	return codec
}

func (s *Service) EncryptKey(key string) (string, error) {
	if s.keys == nil {
		return "", ErrKeyUnavailable
	}
	nonce := make([]byte, s.keys.NonceSize())
	rand.Read(nonce)
	sealed := s.keys.Seal(nonce, nonce, []byte(key), []byte(providerKeyContext))
	return base64.RawStdEncoding.EncodeToString(sealed), nil
}

func (s *Service) decryptKey(encoded string) (string, error) {
	if s.keys == nil {
		return "", ErrKeyUnavailable
	}
	sealed, err := base64.RawStdEncoding.DecodeString(encoded)
	if err != nil || len(sealed) < s.keys.NonceSize()+s.keys.Overhead() {
		return "", errKeyUnreadable
	}
	plain, err := s.keys.Open(nil, sealed[:s.keys.NonceSize()], sealed[s.keys.NonceSize():], []byte(providerKeyContext))
	if err != nil || len(plain) < 5 {
		return "", errKeyUnreadable
	}
	return string(plain), nil
}

func (s *Service) KeyTail(encoded string) (string, error) {
	key, err := s.decryptKey(encoded)
	if err != nil {
		return "", err
	}
	return key[len(key)-4:], nil
}
