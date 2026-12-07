/**
 * 문제 온도(서비스 난이도). 0~100 정수, 높을수록 어렵다. DB CHECK 도 같은 범위다.
 * 화면의 구간 이름(차가움~펄펄)과 온도계 색은 프론트가 정한다.
 */
export const TEMPERATURE_MIN = 0;
export const TEMPERATURE_MAX = 100;

/** 체감 투표로 온도를 올리거나 내릴 때 한 번에 움직이는 폭 */
export const TEMPERATURE_STEP = 10;
