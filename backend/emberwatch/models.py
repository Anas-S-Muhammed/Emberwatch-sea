"""Shared contracts. All timestamps are UTC; coordinates are WGS84."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Confidence = Literal["low", "nominal", "high"]
Mode = Literal["demo", "live"]


class Observation(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    id: str
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    acquired_at: datetime
    frp: float = Field(ge=0)
    confidence: Confidence
    satellite: str
    country: str
    h3: str
    mode: Mode

    @field_validator("acquired_at")
    @classmethod
    def timezone_required(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("Timezone-aware timestamp required")
        return value


class Population(BaseModel):
    people: float = Field(ge=0)
    source: str
    year: int
    coverage: float = Field(ge=0, le=1)
