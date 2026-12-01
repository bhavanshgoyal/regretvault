package com.regretvault.controller;

import com.regretvault.entity.Item;
import com.regretvault.repository.ItemRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ItemController.class)
class ItemControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ItemRepository itemRepository;

    @Test
    void listItems_returnsSortedCatalogJson() throws Exception {
        Item item1 = new Item("OP-1 Field Portable Synth", "AUDIO // HARDWARE", 199900, 2, "/drops/op1-field.svg");
        ReflectionTestUtils.setField(item1, "id", 1L);
        ReflectionTestUtils.setField(item1, "version", 0L);

        Item item2 = new Item("Leica M6 TTL Matte Black", "OPTICS // ANALOG", 345000, 1, "/drops/leica-m6.svg");
        ReflectionTestUtils.setField(item2, "id", 2L);
        ReflectionTestUtils.setField(item2, "version", 0L);

        when(itemRepository.findAll(Sort.by(Sort.Direction.ASC, "id"))).thenReturn(List.of(item1, item2));

        mockMvc.perform(get("/api/items"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(1))
                .andExpect(jsonPath("$[0].title").value("OP-1 Field Portable Synth"))
                .andExpect(jsonPath("$[0].priceCents").value(199900))
                .andExpect(jsonPath("$[0].stockCount").value(2))
                .andExpect(jsonPath("$[1].id").value(2))
                .andExpect(jsonPath("$[1].stockCount").value(1));
    }
}
