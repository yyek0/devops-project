package models

type Analytics struct {
	Daily []struct {
		Day   string `json:"day"`
		Count int    `json:"count"`
	} `json:"daily"`
	Sources []struct {
		Source string `json:"source"`
		Count  int    `json:"count"`
	} `json:"sources"`
	Campaigns []struct {
		Campaign  *string `json:"campaign"`
		Count     int     `json:"count"`
		Contracts int     `json:"contracts"`
	} `json:"campaigns"`
	Funnel []struct {
		Status     string   `json:"status"`
		Count      int      `json:"count"`
		Reached    int      `json:"reached"`
		Conversion *float64 `json:"conversion"`
	} `json:"funnel"`
}
