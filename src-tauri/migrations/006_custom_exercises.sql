-- Omat liikkeet (#11): käyttäjän lisäämät liikkeet samassa taulussa kuin liikepankki.
-- Omien liikkeiden slug alkaa "oma-", eikä liikepankin synkronointi koske niihin.
ALTER TABLE exercises ADD COLUMN is_custom INTEGER NOT NULL DEFAULT 0;
ALTER TABLE exercises ADD COLUMN tips TEXT;
-- Kuormatyyppi (kehonpaino | kasipaino | kahvakuula | levytanko) ja yksikkö (toistot | sekunnit)
ALTER TABLE exercises ADD COLUMN load_type TEXT;
ALTER TABLE exercises ADD COLUMN unit TEXT;
